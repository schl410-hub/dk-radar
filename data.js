/* 딮기 시그널 · 데이터
 * 5인(도란·카나비·쇼메이커·스매쉬·딜라이트) 솔로랭크/대회 기록: KO.LOL · OP.GG · u.gg 공개 전적을
 * 2026-11-26에 확인해 옮겼습니다. 자동 갱신이 아니라서 새 경기는 서버 폴링(/api/solo)에서 붙입니다.
 *
 * 방송국·하이라이트 링크는 2026-11-27에 직접 확인한 값입니다.
 *  - 방송국: CHZZK 채널 API / SOOP 스테이션 API 로 실제 존재·이름을 확인
 *  - 하이라이트: LCK 공식 유튜브에서 검색해 oEmbed 로 재생 가능 여부를 확인
 * 이름·포지션처럼 언어별로 달라지는 값은 { ko, en, ja } 묶음으로 둡니다.
 */
const LAST_CHECKED = '2026-11-26T17:07:00+09:00';

/* 공식 채널 (2026-11-27 확인) */
const CHANNELS = {
  lckChzzk: 'https://chzzk.naver.com/9381e7d6816e6d915a44a13c0195b202',
  lckSoop: 'https://ch.sooplive.co.kr/aflol',
  lckYoutube: 'https://www.youtube.com/@LCK',
  dkYoutube: 'https://www.youtube.com/@DplusKia_LOL',
  lolesportsSchedule: {
    ko: 'https://lolesports.com/ko-KR/schedule',
    en: 'https://lolesports.com/en-US/schedule',
    ja: 'https://lolesports.com/ja-JP/schedule',
    'vi': 'https://lolesports.com/en-US/schedule', es: 'https://lolesports.com/es-ES/schedule', pt: 'https://lolesports.com/pt-BR/schedule', th: 'https://lolesports.com/en-US/schedule', id: 'https://lolesports.com/en-US/schedule' }
};

/* 하이라이트 아카이브 태그 — 검색과 배지에 함께 씁니다 (KO/EN/JA/ZH) */
const HL_TAGS = {
  lck: { ko: 'LCK', en: 'LCK', ja: 'LCK', zh: 'LCK', tw: 'LCK', 'vi': 'LCK', es: 'LCK', pt: 'LCK', th: 'LCK', id: 'LCK' },
  worlds: { ko: '월즈', en: 'Worlds', ja: 'ワールズ', zh: '世界赛', tw: '世界大賽', 'vi': 'Worlds', es: 'Mundial', pt: 'Worlds', th: 'Worlds', id: 'Worlds' },
  msi: { ko: 'MSI', en: 'MSI', ja: 'MSI', zh: 'MSI', tw: 'MSI', 'vi': 'MSI', es: 'MSI', pt: 'MSI', th: 'MSI', id: 'MSI' },
  lckcup: { ko: 'LCK 컵', en: 'LCK Cup', ja: 'LCKカップ', zh: 'LCK 杯', tw: 'LCK 盃', 'vi': 'LCK Cup', es: 'LCK Cup', pt: 'LCK Cup', th: 'LCK Cup', id: 'LCK Cup' },
  playoffs: { ko: '플레이오프', en: 'Playoffs', ja: 'プレーオフ', zh: '季后赛', tw: '季後賽', 'vi': 'Playoffs', es: 'Playoffs', pt: 'Playoffs', th: 'เพลย์ออฟ', id: 'Playoff' },
  final: { ko: '결승', en: 'Final', ja: '決勝', zh: '决赛', tw: '決賽', 'vi': 'Chung kết', es: 'Final', pt: 'Final', th: 'รอบชิง', id: 'Final' },
  pentakill: { ko: '펜타킬', en: 'Pentakill', ja: 'ペンタキル', zh: '五杀', tw: '五殺', 'vi': 'Pentakill', es: 'Pentakill', pt: 'Pentakill', th: 'เพนต้าคิล', id: 'Pentakill' },
  carry: { ko: '캐리', en: 'Carry', ja: 'キャリー', zh: '带飞', tw: 'Carry', 'vi': 'Gánh đội', es: 'Carry', pt: 'Carry', th: 'แบก', id: 'Carry' },
  comeback: { ko: '역전극', en: 'Comeback', ja: '逆転劇', zh: '逆转', tw: '逆轉', 'vi': 'Lội ngược dòng', es: 'Remontada', pt: 'Virada', th: 'พลิกเกม', id: 'Comeback' },
  top: { ko: '탑', en: 'Top', ja: 'トップ', zh: '上路', tw: '上路', 'vi': 'Đường trên', es: 'Top', pt: 'Topo', th: 'เลนบน', id: 'Top' },
  jgl: { ko: '정글', en: 'Jungle', ja: 'ジャングル', zh: '打野', tw: '打野', 'vi': 'Đi rừng', es: 'Jungla', pt: 'Selva', th: 'ป่า', id: 'Jungle' },
  mid: { ko: '미드', en: 'Mid', ja: 'ミッド', zh: '中路', tw: '中路', 'vi': 'Đường giữa', es: 'Mid', pt: 'Meio', th: 'เลนกลาง', id: 'Mid' },
  adc: { ko: '원딜', en: 'ADC', ja: 'ADC', zh: '射手', tw: '射手', 'vi': 'Xạ thủ', es: 'ADC', pt: 'ADC', th: 'แครี่', id: 'ADC' },
  sup: { ko: '서폿', en: 'Support', ja: 'サポート', zh: '辅助', tw: '輔助', 'vi': 'Hỗ trợ', es: 'Support', pt: 'Suporte', th: 'ซัพพอร์ต', id: 'Support' },
  rookie: { ko: '신인왕', en: 'Rookie of the Year', ja: '新人王', zh: '最佳新人', tw: '最佳新人', 'vi': 'Tân binh xuất sắc nhất', es: 'Novato del año', pt: 'Novato do ano', th: 'รุกกี้แห่งปี', id: 'Rookie Terbaik' },
  win300: { ko: '300승', en: '300th win', ja: '通算300勝', zh: '300胜', tw: '300勝', 'vi': '300 trận thắng', es: '300ª victoria', pt: '300ª vitória', th: 'ชนะที่ 300', id: 'Kemenangan ke-300' },
  champion: { ko: '우승', en: 'Title', ja: '優勝', zh: '冠军', tw: '冠軍', 'vi': 'Vô địch', es: 'Título', pt: 'Título', th: 'แชมป์', id: 'Gelar' },
  debut: { ko: '데뷔', en: 'Debut', ja: 'デビュー', zh: '出道', tw: '出道', 'vi': 'Ra mắt', es: 'Debut', pt: 'Estreia', th: 'เดบิวต์', id: 'Debut' },
  gnar: { ko: '나르', en: 'Gnar', ja: 'ナー', zh: '纳尔', tw: '納爾', 'vi': 'Gnar', es: 'Gnar', pt: 'Gnar', th: 'Gnar', id: 'Gnar' },
  jayce: { ko: '제이스', en: 'Jayce', ja: 'ジェイス', zh: '杰斯', tw: '傑斯', 'vi': 'Jayce', es: 'Jayce', pt: 'Jayce', th: 'Jayce', id: 'Jayce' },
  azir: { ko: '아지르', en: 'Azir', ja: 'アジール', zh: '阿兹尔', tw: '阿茲爾', 'vi': 'Azir', es: 'Azir', pt: 'Azir', th: 'Azir', id: 'Azir' },
  leblanc: { ko: '르블랑', en: 'LeBlanc', ja: 'ルブラン', zh: '乐芙兰', tw: '樂芙蘭', 'vi': 'LeBlanc', es: 'LeBlanc', pt: 'LeBlanc', th: 'LeBlanc', id: 'LeBlanc' },
  ambessa: { ko: '암베사', en: 'Ambessa', ja: 'アンベッサ', zh: '安蓓萨', tw: '安蓓薩', 'vi': 'Ambessa', es: 'Ambessa', pt: 'Ambessa', th: 'Ambessa', id: 'Ambessa' },
  kaisa: { ko: '카이사', en: "Kai'Sa", ja: 'カイ＝サ', zh: '卡莎', tw: '凱莎', 'vi': 'Kai\'Sa', es: 'Kai\'Sa', pt: 'Kai\'Sa', th: 'Kai\'Sa', id: 'Kai\'Sa' },
  ksante: { ko: '크산테', en: "K'Sante", ja: 'カサンテ', zh: '克桑提', tw: '卡桑帝', 'vi': 'K\'Sante', es: 'K\'Sante', pt: 'K\'Sante', th: 'K\'Sante', id: 'K\'Sante' },
  rumble: { ko: '럼블', en: 'Rumble', ja: 'ランブル', zh: '兰博', tw: '蘭博', 'vi': 'Rumble', es: 'Rumble', pt: 'Rumble', th: 'Rumble', id: 'Rumble' },
  syndra: { ko: '신드라', en: 'Syndra', ja: 'シンドラ', zh: '辛德拉', tw: '辛德拉', 'vi': 'Syndra', es: 'Syndra', pt: 'Syndra', th: 'Syndra', id: 'Syndra' },
  yone: { ko: '요네', en: 'Yone', ja: 'ヨネ', zh: '永恩', tw: '永恩', 'vi': 'Yone', es: 'Yone', pt: 'Yone', th: 'Yone', id: 'Yone' },
  taliyah: { ko: '탈리야', en: 'Taliyah', ja: 'タリヤ', zh: '塔莉垭', tw: '塔莉埡', 'vi': 'Taliyah', es: 'Taliyah', pt: 'Taliyah', th: 'Taliyah', id: 'Taliyah' },
  zoe: { ko: '조이', en: 'Zoe', ja: 'ゾーイ', zh: '佐伊', tw: '佐伊', 'vi': 'Zoe', es: 'Zoe', pt: 'Zoe', th: 'Zoe', id: 'Zoe' },
  wukong: { ko: '오공', en: 'Wukong', ja: 'ウーコン', zh: '悟空', tw: '悟空', 'vi': 'Wukong', es: 'Wukong', pt: 'Wukong', th: 'Wukong', id: 'Wukong' },
  olaf: { ko: '올라프', en: 'Olaf', ja: 'オラフ', zh: '奥拉夫', tw: '奧拉夫', 'vi': 'Olaf', es: 'Olaf', pt: 'Olaf', th: 'Olaf', id: 'Olaf' },
  nasus: { ko: '나서스', en: 'Nasus', ja: 'ナサス', zh: '内瑟斯', tw: '內瑟斯', 'vi': 'Nasus', es: 'Nasus', pt: 'Nasus', th: 'Nasus', id: 'Nasus' },
  kled: { ko: '클레드', en: 'Kled', ja: 'クレッド', zh: '克烈', tw: '克雷德', 'vi': 'Kled', es: 'Kled', pt: 'Kled', th: 'Kled', id: 'Kled' }
};

/* 영상 카테고리 — 아카이브 칩과 카드 배지에 함께 씁니다 */
const HL_CATS = {
  highlight: { ko: '하이라이트', en: 'Highlights', ja: 'ハイライト', zh: '高光', tw: '精華', 'vi': 'Highlight', es: 'Highlights', pt: 'Highlights', th: 'ไฮไลต์', id: 'Highlights' },
  madmovie: { ko: '매드무비', en: 'Montage', ja: 'マッドムービー', zh: '剪辑', tw: '剪輯', 'vi': 'Montage', es: 'Montaje', pt: 'Montagem', th: 'มอนทาจ', id: 'Montase' },
  behind: { ko: '딮터뷰·비하인드', en: 'Interview & behind', ja: 'インタビュー・舞台裏', zh: '专访·花絮', tw: '專訪·花絮', 'vi': 'Phỏng vấn & hậu trường', es: 'Entrevistas y detrás de cámaras', pt: 'Entrevistas e bastidores', th: 'สัมภาษณ์และเบื้องหลัง', id: 'Wawancara & balik layar' },
  shorts: { ko: '쇼츠', en: 'Shorts', ja: 'ショート', zh: '短片', tw: '短影音', 'vi': 'Shorts', es: 'Shorts', pt: 'Shorts', th: 'ชอร์ตส์', id: 'Shorts' }
};

const PLAYERS = [
  {
    key: 'doran',
    nameKo: '도란',
    nameEn: 'DORAN',
    nameIntl: 'Doran',
    nameJa: 'Doran',
    nameZh: 'Doran',
    nameTw: 'Doran',
    real: '최현준',
    realEn: 'Choi Hyeon-jun',
    realJa: 'チェ・ヒョンジュン',
    realZh: '崔玄准',
    realTw: '崔玄準',
    pos: 'TOP',
    posKo: '탑',
    riotId: '어리고싶다#KR1',
    /* v3.27 시안 — 5인 전 계정(OP.GG Pro·ko.lol·forfeit 확인). 서버는 아래 계정을 모두 확인하고,
     * 화면에는 now/recent 인 계정만 보여 줍니다. */
    accounts: [
      { riotId: '어리고싶다#KR1', role: 'main', region: 'KR', tier: '마스터', lp: '55 LP', wins: 771, losses: 716, now: true, last: '오늘 00:45' },
      { riotId: '123123123213213#KR1', role: 'alt', region: 'KR', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: '2633831929956160#KR1', role: 'alt', region: 'KR', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: 'buriburii#1234', role: 'alt', region: 'NA', tier: '다이아몬드 1', lp: '75 LP', wins: 54, losses: 32, last: '—' },
      { riotId: 'HLE TOP#1234', role: 'alt', region: 'EUW', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' }
    ],
    birthday: '2000-07-22',
    debut: '2019-07-20',
    debutNote: { ko: '2019 LCK 서머 · Griffin', en: 'LCK Summer 2019 · Griffin', ja: '2019 LCKサマー · Griffin', zh: '2019 LCK 夏季赛 · Griffin', tw: '2019 LCK 夏季賽 · Griffin', vi: 'LCK Mùa Hè 2019 · Griffin', es: 'LCK verano 2019 · Griffin', pt: 'LCK verão 2019 · Griffin', th: 'LCK ซัมเมอร์ 2019 · Griffin', id: 'LCK Summer 2019 · Griffin' },
    tier: '마스터',
    tierKey: 'MASTER',
    tierRank: '',
    lp: '55 LP',
    lpValue: 55,
    wins: 771,
    losses: 716,
    record: '771승 716패 · 승률 52%',
    best: '최고 챌린저 1,891 LP',
    opgg: 'https://op.gg/ko/lol/summoners/kr/%EC%96%B4%EB%A6%AC%EA%B3%A0%EC%8B%B6%EB%8B%A4-KR1',
    profile: 'https://ko.lol/ko/pros/doran/',
    statsLabel: 'OP.GG ↗',
    heroLink: { label: 'DK 영입 발표', url: 'https://www.xportsnews.com/article/2222289' },
    streams: [
      { platform: 'soop', url: 'https://ch.sooplive.co.kr/choi15778', handle: '도란도라아안' },
      { platform: 'chzzk', url: 'https://chzzk.naver.com/20e11539e1afa21fc959dd3f4ff2332c', handle: '도란도란란' }
    ],
    highlights: [
      { id: 'FDos-nzB8HE', len: '10:04', channel: 'T1', team: 'T1', year: 2026, match: { ko: '도란 · 도베사', en: 'Doran · Ambessa', ja: 'Doran · アンベッサ', zh: 'Doran · 安蓓萨', tw: 'Doran · 安蓓薩', 'vi': 'Doran · Ambessa', es: 'Doran · Ambessa', pt: 'Doran · Ambessa', th: 'Doran · Ambessa', id: 'Doran · Ambessa' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: ['top', 'carry'], cat: 'highlight', champ: ['ambessa'], point: { ko: '도베사 발견', en: 'Doran + Ambessa spotted', ja: 'ドベッサ発見', zh: '发现“多蓓萨”', tw: '發現“多蓓薩”', vi: 'Doran + Ambessa xuất hiện', es: 'Doran y Ambessa, cazados', pt: 'Doran e Ambessa avistados', th: 'เจอ Doran + Ambessa', id: 'Doran + Ambessa terlihat' } },
      { id: '7wZxtaNDCTI', len: '9:48', channel: 'T1', team: 'T1', year: 2025, match: { ko: '도란 · 암베사 연습', en: 'Doran · Ambessa practice', ja: 'Doran · アンベッサ練習', zh: 'Doran · 安蓓萨练习', tw: 'Doran · 安蓓薩練習', 'vi': 'Doran · luyện Ambessa', es: 'Doran · práctica con Ambessa', pt: 'Doran · treino de Ambessa', th: 'Doran · ซ้อม Ambessa', id: 'Doran · latihan Ambessa' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: ['top'], cat: 'highlight', champ: ['ambessa'], point: { ko: '도란의 암베사 깎기 1일차', en: 'Doran grinds Ambessa, day one', ja: 'Doranのアンベッサ仕上げ1日目', zh: 'Doran打磨安蓓萨第一天', tw: 'Doran打磨安蓓薩第一天', vi: 'Doran luyện Ambessa ngày 1', es: 'Doran pule a Ambessa, día uno', pt: 'Doran treina Ambessa, dia um', th: 'Doran ซ้อม Ambessa วันที่หนึ่ง', id: 'Doran latihan Ambessa, hari pertama' } },
      { id: 'uzkulCX1cvw', len: '12:13', channel: 'LCK', team: 'T1', year: 2026, match: { ko: 'T1 vs BFX · 4세트', en: 'T1 vs BFX · Game 4', ja: 'T1 vs BFX 第4試合', zh: 'T1 vs BFX · 第4局', tw: 'T1 vs BFX · 第4局', 'vi': 'T1 vs BFX · Ván 4', es: 'T1 vs BFX · Juego 4', pt: 'T1 vs BFX · Jogo 4', th: 'T1 vs BFX · เกมที่ 4', id: 'T1 vs BFX · Game 4' }, event: { ko: '2026 우리은행 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026 (Woori Bank)', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: ['playoffs', 'lck', 'top'] , cat: 'highlight', point: { ko: '건실한 청년, 4세트를 매듭짓다', en: 'The steady hand closes out Game 4', ja: '堅実な青年、第4試合を締める', zh: '沉稳青年收下第4局', tw: '沉穩青年收下第4局', vi: 'Chàng trai vững chãi khép lại ván 4', es: 'El joven sereno cierra el juego 4', pt: 'O jovem sereno fecha o jogo 4', th: 'หนุ่มมั่นคงปิดเกมที่ 4', id: 'Pemuda tenang menutup game 4' } },

      { id: 'zmt-dT7garg', len: '13:10', channel: 'LCK', team: 'T1', year: 2026, match: { ko: 'T1 vs DK · 2세트', en: 'T1 vs DK · Game 2', ja: 'T1 vs DK 第2試合', zh: 'T1 vs DK · 第2局', tw: 'T1 vs DK · 第2局', 'vi': 'T1 vs DK · Ván 2', es: 'T1 vs DK · Juego 2', pt: 'T1 vs DK · Jogo 2', th: 'T1 vs DK · เกมที่ 2', id: 'T1 vs DK · Game 2' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: ['lck', 'top', 'carry'] , cat: 'highlight', point: { ko: '서커스를 시작해볼까', en: 'Shall we start the circus?', ja: 'サーカスを始めようか', zh: '来场马戏吧', tw: '來場馬戲吧', vi: 'Bắt đầu màn xiếc nhé?', es: '¿Empezamos el circo?', pt: 'Vamos começar o circo?', th: 'เริ่มละครสัตว์กันเลยไหม', id: 'Mau mulai sirkusnya?' } },

      { id: 'sqjM3EJO7ng', len: '11:04', channel: 'LCK', team: 'T1', year: 2025, match: { ko: 'T1 vs HLE · 4세트', en: 'T1 vs HLE · Game 4', ja: 'T1 vs HLE 第4試合', zh: 'T1 vs HLE · 第4局', tw: 'T1 vs HLE · 第4局', 'vi': 'T1 vs HLE · Ván 4', es: 'T1 vs HLE · Juego 4', pt: 'T1 vs HLE · Jogo 4', th: 'T1 vs HLE · เกมที่ 4', id: 'T1 vs HLE · Game 4' }, event: { ko: '2025 우리은행 LCK CUP 플레이오프', en: '2025 LCK Cup Playoffs', ja: '2025 LCKカップ プレーオフ', zh: '2025 LCK 杯 季后赛', tw: '2025 LCK 盃 季後賽', 'vi': 'Playoffs LCK Cup 2025 (Woori Bank)', es: 'Playoffs de la LCK Cup 2025', pt: 'Playoffs da LCK Cup 2025', th: 'เพลย์ออฟ LCK Cup 2025', id: 'Playoff LCK Cup 2025' }, tags: ['lckcup', 'playoffs', 'top'] , cat: 'highlight', point: { ko: '짜잔, 내가 도란왔다', en: 'Ta-da — Doran has arrived', ja: 'じゃじゃーん、Doran参上', zh: '闪亮登场，Doran来了', tw: '閃亮登場，Doran來了', vi: 'Ta-da, Doran đã đến', es: 'Tachán, llegó Doran', pt: 'Tchã, o Doran chegou', th: 'แท-ดา Doran มาแล้ว', id: 'Ta-da, Doran datang' } },

      { id: 'gJarHbioMEg', len: '11:00', channel: 'LCK', team: 'Gen.G', year: 2023, match: { ko: 'T1 vs GEN · 1세트', en: 'T1 vs GEN · Game 1', ja: 'T1 vs GEN 第1試合', zh: 'T1 vs GEN · 第1局', tw: 'T1 vs GEN · 第1局', 'vi': 'T1 vs GEN · Ván 1', es: 'T1 vs GEN · Juego 1', pt: 'T1 vs GEN · Jogo 1', th: 'T1 vs GEN · เกมที่ 1', id: 'T1 vs GEN · Game 1' }, event: { ko: '2023 LCK 스프링 결승', en: '2023 LCK Spring Final', ja: '2023 LCK スプリング決勝', zh: '2023 LCK 春季赛决赛', tw: '2023 LCK 春季賽決賽', 'vi': 'Chung kết LCK Mùa Xuân 2023', es: 'Final de primavera de la LCK 2023', pt: 'Final de primavera da LCK 2023', th: 'รอบชิง LCK สปริง 2023', id: 'Final LCK Spring 2023' }, tags: ['lck', 'final', 'top', 'carry'] , cat: 'highlight', point: { ko: '도란의 탑 단속', en: 'Doran\'s top-lane crackdown', ja: 'Doranのトップ取り締まり', zh: 'Doran的上路整治', tw: 'Doran的上路整治', vi: 'Doran dọn dẹp đường trên', es: 'Doran pone orden en la top', pt: 'Doran põe ordem na rota superior', th: 'Doran ดูแลเลนบน', id: 'Doran menertibkan lane atas' } },

      { id: 'H4Tp-sRSp2Y', len: '3:02', channel: 'LoL Esports', team: 'HLE', year: 2024, match: { ko: '도란 · 나르 대형 궁', en: 'Doran · huge Gnar ult', ja: 'Doran · ナー特大ウルト', zh: 'Doran · 纳尔巨量控制', tw: 'Doran · 納爾巨量控制', 'vi': 'Doran · chiêu cuối Gnar cực lớn', es: 'Doran · Mega Gnar definitiva', pt: 'Doran · ultimate de Mega Gnar', th: 'Doran · อัลติ Mega Gnar', id: 'Doran · ulti Mega Gnar' }, event: { ko: 'LoL Esports · TOP 5 PLAYS', en: 'LoL Esports · TOP 5 PLAYS', ja: 'LoL Esports · TOP 5 PLAYS', zh: 'LoL Esports · TOP 5 PLAYS', tw: 'LoL Esports · TOP 5 PLAYS', 'vi': 'LoL Esports · TOP 5 PHA HAY', es: 'LoL Esports · TOP 5 JUGADAS', pt: 'LoL Esports · TOP 5 JOGADAS', th: 'LoL Esports · 5 ไฮไลต์ยอดเยี่ยม', id: 'LoL Esports · TOP 5 AKSI' }, tags: ['top', 'carry', 'gnar'] , cat: 'highlight', champ: ['gnar'], point: { ko: '나르 메가 궁 한 방', en: 'One huge Mega Gnar ult', ja: 'ナー メガウルト一発', zh: '纳尔巨型形态一记大招', tw: '納爾巨型形態一記大招', vi: 'Một chiêu cuối Mega Gnar', es: 'Una Mega Gnar definitiva', pt: 'Uma ultimate de Mega Gnar', th: 'อัลติ Mega Gnar ครั้งเดียว', id: 'Satu ulti Mega Gnar' } },

      { id: 'q_2YoaayhFg', len: '3:29', channel: 'LoL Esports', team: 'Gen.G', year: 2023, match: { ko: 'Gen.G vs T1 · LCK 결승', en: 'Gen.G vs T1 · LCK Final', ja: 'Gen.G vs T1 · LCK決勝', zh: 'Gen.G vs T1 · LCK决赛', tw: 'Gen.G vs T1 · LCK決賽', 'vi': 'Gen.G vs T1 · Chung kết LCK', es: 'Gen.G vs T1 · Final de la LCK', pt: 'Gen.G vs T1 · Final da LCK', th: 'Gen.G vs T1 · รอบชิง LCK', id: 'Gen.G vs T1 · Final LCK' }, event: { ko: 'LoL Esports · Plays of the Week', en: 'LoL Esports · Plays of the Week', ja: 'LoL Esports · Plays of the Week', zh: 'LoL Esports · Plays of the Week', tw: 'LoL Esports · Plays of the Week', 'vi': 'LoL Esports · Pha hay trong tuần', es: 'LoL Esports · Jugadas de la semana', pt: 'LoL Esports · Jogadas da semana', th: 'LoL Esports · ไฮไลต์ประจำสัปดาห์', id: 'LoL Esports · Aksi Minggu Ini' }, tags: ['lck', 'final', 'carry', 'comeback'] , cat: 'highlight', point: { ko: '결승에서 T1을 무너뜨린 이변', en: 'The upset that wrecked T1 in the final', ja: '決勝でT1を崩した番狂わせ', zh: '决赛掀翻 T1 的爆冷', tw: '決賽掀翻 T1 的爆冷', vi: 'Cú lật đổ T1 ở chung kết', es: 'La sorpresa que hundió a T1 en la final', pt: 'A zebra que derrubou a T1 na final', th: 'เซอร์ไพรส์ที่ล้ม T1 ในรอบชิง', id: 'Kejutan yang menjatuhkan T1 di final' } },

      { id: 'J8XPHKlTBLM', len: '8:27', channel: 'LoL Esports', team: 'DRX', year: 2020, match: { ko: 'DRX · 월즈 그룹 스테이지', en: 'DRX · Worlds group stage', ja: 'DRX · ワールズ グループステージ', zh: 'DRX · 世界赛小组赛', tw: 'DRX · 世界大賽小組賽', 'vi': 'DRX · vòng bảng Worlds', es: 'DRX · fase de grupos del Mundial', pt: 'DRX · fase de grupos do Worlds', th: 'DRX · รอบแบ่งกลุ่ม Worlds', id: 'DRX · fase grup Worlds' }, event: { ko: 'Worlds 2020 · Lane Kingdom', en: 'Worlds 2020 · Lane Kingdom', ja: 'Worlds 2020 · Lane Kingdom', zh: 'Worlds 2020 · Lane Kingdom', tw: 'Worlds 2020 · Lane Kingdom', 'vi': 'Worlds 2020 · Lane Kingdom', es: 'Mundial 2020 · Lane Kingdom', pt: 'Worlds 2020 · Lane Kingdom', th: 'Worlds 2020 · Lane Kingdom', id: 'Worlds 2020 · Lane Kingdom' }, tags: ['worlds', 'top', 'carry', 'jayce'] , cat: 'highlight', champ: ['jayce'], point: { ko: '월즈 그룹 스테이지 제이스 캐리', en: 'Jayce carries the Worlds group stage', ja: 'ワールズGSのジェイスキャリー', zh: '世界赛小组赛的杰斯带飞', tw: '世界大賽小組賽的傑斯Carry', vi: 'Jayce gánh vòng bảng Worlds', es: 'Jayce carrilea en la fase de grupos', pt: 'Jayce carrega na fase de grupos', th: 'Jayce แบกในรอบแบ่งกลุ่ม', id: 'Jayce mengangkat fase grup' } },
      { id: 'geP1C28wCeE', len: '3:20', channel: 'T1', team: 'T1', year: 2026, match: { ko: '도란 이별 영상', en: 'Doran farewell film', ja: 'Doran 卒業映像', zh: 'Doran告别影像', tw: 'Doran告別影像', 'vi': 'Video chia tay của Doran', es: 'Despedida de Doran', pt: 'Despedida do Doran', th: 'วิดีโออำลา Doran', id: 'Film perpisahan Doran' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'behind', player: 'doran', point: { ko: '고마워요, 최현준 — T1과의 2년', en: 'Thank you, Hyeon-jun — two years with T1', ja: 'ありがとう、チェ・ヒョンジュン — T1での2年', zh: '谢谢你，崔玄准 — 与 T1 的两年', tw: '謝謝你，崔玄準 — 與 T1 的兩年', 'vi': 'Cảm ơn Hyeon-jun — hai năm cùng T1', es: 'Gracias, Hyeon-jun — dos años con T1', pt: 'Obrigado, Hyeon-jun — dois anos na T1', th: 'ขอบคุณ ฮยอนจุน — สองปีกับ T1', id: 'Terima kasih, Hyeon-jun — dua tahun di T1' } },
      { id: 'o1E-pxEdRw8', len: '9:46', channel: 'T1', team: 'T1', year: 2026, match: { ko: 'T1 vs MKOI · 스위스 3R', en: 'T1 vs MKOI · Swiss R3', ja: 'T1 vs MKOI スイス3R', zh: 'T1 vs MKOI · 瑞士轮 3R', tw: 'T1 vs MKOI · 瑞士輪 3R', 'vi': 'T1 vs MKOI · Thụy Sĩ vòng 3', es: 'T1 vs MKOI · Suiza R3', pt: 'T1 vs MKOI · Suíça R3', th: 'T1 vs MKOI · สวิส R3', id: 'T1 vs MKOI · Swiss R3' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', player: 'doran', point: { ko: '불멸의 도란, MKOI전', en: 'Immortal Doran vs MKOI', ja: '不滅のDoran、MKOI戦', zh: '不灭的Doran，对阵 MKOI', tw: '不滅的Doran，對陣 MKOI', 'vi': 'Doran bất tử, gặp MKOI', es: 'Doran inmortal contra MKOI', pt: 'Doran imortal contra a MKOI', th: 'Doran ผู้เป็นอมตะ พบ MKOI', id: 'Doran abadi vs MKOI' } },
      { id: 'oxbm2AhUrzs', len: '11:33', channel: 'T1', team: 'T1', year: 2026, match: { ko: '도란 · 탑', en: 'Doran · Top', ja: 'Doran · トップ', zh: 'Doran · 上路', tw: 'Doran · 上路', 'vi': 'Doran · Đường trên', es: 'Doran · Top', pt: 'Doran · Topo', th: 'Doran · เลนบน', id: 'Doran · Top' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', player: 'doran', point: { ko: '도끼보다 망치', en: 'Hammer over axe', ja: '斧よりハンマー', zh: '比起斧头，锤子更好', tw: '比起斧頭，錘子更好', 'vi': 'Búa hơn rìu', es: 'Mejor martillo que hacha', pt: 'Martelo em vez de machado', th: 'ค้อนดีกว่าขวาน', id: 'Palu lebih baik dari kapak' } },
      { id: 'g0t_SV-6ykU', len: '10:27', channel: 'T1', team: 'T1', year: 2026, match: { ko: '도란 · 크산테', en: 'Doran · K\'Sante', ja: 'Doran · カサンテ', zh: 'Doran · 克桑提', tw: 'Doran · 卡桑帝', 'vi': 'Doran · K\'Sante', es: 'Doran · K\'Sante', pt: 'Doran · K\'Sante', th: 'Doran · K\'Sante', id: 'Doran · K\'Sante' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', champ: ['ksante'], player: 'doran', point: { ko: '도도한 도산테', en: 'Doran the K\'Sante', ja: 'ドドンなドサンテ', zh: '傲娇的Doran桑提', tw: '傲嬌的Doran桑提', 'vi': 'Doran K\'Sante đầy kiêu hãnh', es: 'Doran hecho K\'Sante', pt: 'Doran de K\'Sante', th: 'Doran ในร่าง K\'Sante', id: 'Doran si K\'Sante' } },
      { id: '8vMuHvDkNFg', len: '9:07', channel: 'T1', team: 'T1', year: 2026, match: { ko: '도란 · 탑', en: 'Doran · Top', ja: 'Doran · トップ', zh: 'Doran · 上路', tw: 'Doran · 上路', 'vi': 'Doran · Đường trên', es: 'Doran · Top', pt: 'Doran · Topo', th: 'Doran · เลนบน', id: 'Doran · Top' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', player: 'doran', point: { ko: '분노조절 잘해', en: 'Anger management, mastered', ja: '怒りのコントロールは完璧', zh: '情绪管理很到位', tw: '情緒管理很到位', 'vi': 'Kiểm soát cơn giận quá giỏi', es: 'Control de la ira, aprobado', pt: 'Controle da raiva, dominado', th: 'ควบคุมอารมณ์เก่งมาก', id: 'Kontrol emosi, lancar' } },
      { id: 'N_YDbqf8BuE', len: '9:35', channel: 'T1', team: 'T1', year: 2026, match: { ko: '도란 · 탑', en: 'Doran · Top', ja: 'Doran · トップ', zh: 'Doran · 上路', tw: 'Doran · 上路', 'vi': 'Doran · Đường trên', es: 'Doran · Top', pt: 'Doran · Topo', th: 'Doran · เลนบน', id: 'Doran · Top' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', player: 'doran', point: { ko: '현준이가 현준이에게', en: 'Hyeon-jun versus Hyeon-jun', ja: 'ヒョンジュンがヒョンジュンに', zh: '现准对现准', tw: '現準對現準', 'vi': 'Hyeon-jun gặp Hyeon-jun', es: 'Hyeon-jun contra Hyeon-jun', pt: 'Hyeon-jun contra Hyeon-jun', th: 'ฮยอนจุนปะทะฮยอนจุน', id: 'Hyeon-jun lawan Hyeon-jun' } },
      { id: 'YsBGfmshBNU', len: '8:56', channel: 'T1', team: 'T1', year: 2025, match: { ko: '도란 · 럼블', en: 'Doran · Rumble', ja: 'Doran · ランブル', zh: 'Doran · 兰博', tw: 'Doran · 蘭博', 'vi': 'Doran · Rumble', es: 'Doran · Rumble', pt: 'Doran · Rumble', th: 'Doran · Rumble', id: 'Doran · Rumble' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', champ: ['rumble'], player: 'doran', point: { ko: '슈퍼 갤럭시 란블 출격', en: 'Super Galaxy Rumble deploys', ja: 'スーパーギャラクシー・ランブル出撃', zh: '超级银河兰博出击', tw: '超級銀河蘭博出擊', 'vi': 'Super Galaxy Rumble xuất trận', es: 'Super Galaxy Rumble al ataque', pt: 'Super Galaxy Rumble em ação', th: 'Super Galaxy Rumble ออกโรง', id: 'Super Galaxy Rumble meluncur' } },
      { id: 'DG6ZjU_hrPA', len: '11:29', channel: 'LCK', team: 'HLE', year: 2024, match: { ko: 'KT vs HLE · 2세트', en: 'KT vs HLE · Game 2', ja: 'KT vs HLE 第2試合', zh: 'KT vs HLE · 第2局', tw: 'KT vs HLE · 第2局', 'vi': 'KT vs HLE · Ván 2', es: 'KT vs HLE · Juego 2', pt: 'KT vs HLE · Jogo 2', th: 'KT vs HLE · เกมที่ 2', id: 'KT vs HLE · Game 2' }, event: { ko: '2024 LCK 서머', en: '2024 LCK Summer', ja: '2024 LCK サマー', zh: '2024 LCK 夏季赛', tw: '2024 LCK 夏季賽', 'vi': 'LCK Mùa Hè 2024', es: 'LCK verano 2024', pt: 'LCK verão 2024', th: 'LCK ซัมเมอร์ 2024', id: 'LCK Summer 2024' }, tags: [], cat: 'highlight', champ: ['gnar'], player: 'doran', point: { ko: '마! 도란나르!', en: 'Doran Gnar, take that!', ja: 'それっ、Doranナー！', zh: '看招，Doran纳尔！', tw: '看招，Doran納爾！', 'vi': 'Đấy! Doran Gnar!', es: '¡Doran Gnar, toma ya!', pt: 'Doran Gnar, toma essa!', th: 'Doran Gnar เอาซี่!', id: 'Doran Gnar, rasakan!' } },
      { id: '2N5-fS-7D18', len: '6:59', channel: 'LCK', team: 'T1', year: 2026, match: { ko: 'DNS vs T1 · 2세트', en: 'DNS vs T1 · Game 2', ja: 'DNS vs T1 第2試合', zh: 'DNS vs T1 · 第2局', tw: 'DNS vs T1 · 第2局', 'vi': 'DNS vs T1 · Ván 2', es: 'DNS vs T1 · Juego 2', pt: 'DNS vs T1 · Jogo 2', th: 'DNS vs T1 · เกมที่ 2', id: 'DNS vs T1 · Game 2' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'highlight', champ: ['gnar'], player: 'doran', point: { ko: '경기 종료 나르 캐리', en: 'Gnar closes it out', ja: '試合を決めたナー', zh: '纳尔终结比赛', tw: '納爾終結比賽', 'vi': 'Gnar kết liễu trận đấu', es: 'Gnar cierra el partido', pt: 'Gnar fecha a partida', th: 'Gnar ปิดเกม', id: 'Gnar menutup pertandingan' } },
      { id: 'ih-YpqA-Bgs', len: '17:15', channel: 'T1', team: 'T1', year: 2026, match: { ko: 'T1 비하인드', en: 'T1 behind', ja: 'T1 舞台裏', zh: 'T1 花絮', tw: 'T1 花絮', 'vi': 'Hậu trường T1', es: 'T1 por dentro', pt: 'T1 por dentro', th: 'เบื้องหลัง T1', id: 'T1 di balik layar' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'behind', player: 'doran', point: { ko: '도란 강아지 유치원 1편', en: 'Doran\'s puppy kindergarten, ep.1', ja: 'Doranの子犬幼稚園 第1話', zh: 'Doran小狗幼儿园 第1集', tw: 'Doran小狗幼兒園 第1集', 'vi': 'Lớp mẫu giáo cún của Doran, tập 1', es: 'La guardería de cachorros de Doran, ep. 1', pt: 'A creche de filhotes do Doran, ep. 1', th: 'โรงเรียนอนุบาลลูกสุนัขของ Doran ตอน 1', id: 'TK anjing Doran, ep. 1' } },
      { id: 'OmYopXkcbQk', len: '20:20', channel: 'T1', team: 'T1', year: 2026, match: { ko: 'T1 봉사 활동', en: 'T1 volunteer day', ja: 'T1 奉仕活動', zh: 'T1 公益活动', tw: 'T1 公益活動', 'vi': 'Ngày tình nguyện của T1', es: 'Día de voluntariado de T1', pt: 'Dia de voluntariado da T1', th: 'วันอาสาสมัครของ T1', id: 'Hari relawan T1' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'behind', player: 'doran', point: { ko: 'T1 WISH RUN with 도란', en: 'T1 WISH RUN with Doran', ja: 'T1 WISH RUN with Doran', zh: 'T1 WISH RUN 与Doran', tw: 'T1 WISH RUN 與Doran', 'vi': 'T1 WISH RUN cùng Doran', es: 'T1 WISH RUN con Doran', pt: 'T1 WISH RUN com Doran', th: 'T1 WISH RUN กับ Doran', id: 'T1 WISH RUN bersama Doran' } },
    ],
    note: { ko: '', en: '', ja: '', zh: '', tw: '', 'vi': ''},
    official: {
      stage: { ko: 'Worlds 2026 · 4강', en: 'Worlds 2026 · Semifinals', ja: 'Worlds 2026 · ベスト4', zh: 'Worlds 2026 · 四强', tw: 'Worlds 2026 · 四強', 'vi': 'Worlds 2026 · Bán kết', es: 'Mundial 2026 · Semifinales', pt: 'Worlds 2026 · Semifinais', th: 'Worlds 2026 · รอบรองฯ', id: 'Worlds 2026 · Semifinal' },
      team: 'T1', opp: 'BLG', score: '1 : 3', win: false, date: { ko: '11. 09.', en: 'Nov 9', ja: '11月9日', zh: '11月9日', tw: '11月9日', 'vi': '09/11', es: '9 nov', pt: '9 nov', th: '9 พ.ย.', id: '9 Nov' }
    },
    matches: [
      { d: '11. 25.', t: '21:04', champ: '레넥톤', role: '탑', win: false, kda: '5/9/0', dur: '21:12' },
      { d: '10. 18.', t: '20:39', champ: '암베사', role: '탑', win: true, kda: '9/0/0', dur: '15:20', perfect: true },
      { d: '10. 18.', t: '20:13', champ: '바루스', role: '탑', win: true, kda: '4/3/2', dur: '18:47' },
      { d: '10. 18.', t: '19:41', champ: '카밀', role: '탑', win: true, kda: '10/1/9', dur: '24:42' },
      { d: '10. 18.', t: '19:12', champ: '자헨', role: '탑', win: true, kda: '5/2/7', dur: '21:35' },
      { d: '10. 17.', t: '23:47', champ: '올라프', role: '탑', win: true, kda: '8/1/7', dur: '24:08' },
      { d: '10. 17.', t: '23:11', champ: '럼블', role: '탑', win: false, kda: '4/4/4', dur: '20:31' },
      { d: '10. 17.', t: '22:33', champ: '카밀', role: '탑', win: true, kda: '11/2/3', dur: '24:19' },
      { d: '10. 17.', t: '21:48', champ: '바루스', role: '탑', win: false, kda: '13/11/10', dur: '39:02' },
      { d: '10. 17.', t: '20:12', champ: '올라프', role: '탑', win: true, kda: '4/4/6', dur: '28:44' },
      { d: '10. 16.', t: '23:29', champ: '바루스', role: '탑', win: false, kda: '5/9/2', dur: '21:07' }
    ],
    records: [
      { event: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, result: 'SEMI', set: { w: 8, l: 5 }, key: true },
      { event: { ko: 'MSI 2026', en: 'MSI 2026', ja: 'MSI 2026', zh: 'MSI 2026', tw: 'MSI 2026', 'vi': 'MSI 2026', es: 'MSI 2026', pt: 'MSI 2026', th: 'MSI 2026', id: 'MSI 2026' }, result: '', set: { w: 15, l: 6 } },
      { event: { ko: 'LCK 2026 Playoffs', en: 'LCK 2026 Playoffs', ja: 'LCK 2026 プレーオフ', zh: 'LCK 2026 季后赛', tw: 'LCK 2026 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, result: '', set: { w: 9, l: 9 } },
      { event: { ko: 'LCK 2026 정규 1-2라운드', en: 'LCK 2026 Rounds 1–2', ja: 'LCK 2026 レギュラー 1-2', zh: 'LCK 2026 常规赛 第1-2轮', tw: 'LCK 2026 例行賽 第1-2輪', 'vi': 'LCK 2026 vòng 1-2', es: 'LCK 2026 rondas 1-2', pt: 'LCK 2026 rodadas 1-2', th: 'LCK 2026 รอบ 1-2', id: 'LCK 2026 Ronde 1-2' }, result: '', set: { w: 30, l: 10 } },
      { event: { ko: 'LCK Cup 2026', en: 'LCK Cup 2026', ja: 'LCKカップ 2026', zh: '2026 LCK 杯', tw: '2026 LCK 盃', 'vi': 'LCK Cup 2026', es: 'LCK Cup 2026', pt: 'LCK Cup 2026', th: 'LCK Cup 2026', id: 'LCK Cup 2026' }, result: '', set: { w: 14, l: 9 } },
      { event: { ko: 'EWC 2026', en: 'EWC 2026', ja: 'EWC 2026', zh: 'EWC 2026', tw: 'EWC 2026', 'vi': 'EWC 2026', es: 'EWC 2026', pt: 'EWC 2026', th: 'EWC 2026', id: 'EWC 2026' }, result: '', set: { w: 7, l: 5 } }
    ],
    worlds: { stageKey: 'SEMI', line: { ko: 'BLG에 1:3 패배', en: 'Lost 1–3 to BLG', ja: 'BLGに1-3で敗退', zh: '1:3 负于 BLG', tw: '1:3 負於 BLG', 'vi': 'Thua BLG 1-3', es: 'Derrota 1–3 ante BLG', pt: 'Derrota por 1–3 para a BLG', th: 'แพ้ BLG 1-3', id: 'Kalah 1–3 dari BLG'}, date: { ko: '2026. 11. 09', en: 'Nov 9, 2026', ja: '2026年11月9日', zh: '2026年11月9日', tw: '2026年11月9日', 'vi': '09/11/2026', es: '9 nov 2026', pt: '9 nov 2026', th: '9 พ.ย. 2026', id: '9 Nov 2026' } }
  },
  {
    key: 'kanavi',
    nameKo: '카나비',
    nameEn: 'KANAVI',
    nameIntl: 'Kanavi',
    nameJa: 'Kanavi',
    nameZh: 'Kanavi',
    nameTw: 'Kanavi',
    real: '서진혁',
    realEn: 'Seo Jin-hyeok',
    realJa: 'ソ・ジニョク',
    realZh: '徐进赫',
    realTw: '徐進赫',
    pos: 'JGL',
    posKo: '정글',
    riotId: 'Black#294',
    accounts: [
      { riotId: 'Black#294', role: 'main', region: 'KR', tier: '마스터', lp: '5 LP', wins: 30, losses: 14, now: true, last: '오늘' },
      { riotId: 'vinaka#KR1', role: 'alt', region: 'KR', tier: '다이아몬드 2', lp: '75 LP', wins: 349, losses: 273, last: '82일 전' },
      { riotId: '38801035del#KR1', role: 'alt', region: 'KR', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: 'lqslqslqslqs#KR1', role: 'alt', region: 'KR', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: '95360218del#KR1', role: 'alt', region: 'KR', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: 'Lillie#397', role: 'alt', region: 'NA', tier: '다이아몬드 1', lp: '75 LP', wins: 20, losses: 8, last: '—' },
      { riotId: 'alltimesleepy#NA1', role: 'alt', region: 'NA', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: 'srcrd#EUW', role: 'alt', region: 'EUW', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' }
    ],
    birthday: '2000-11-02',
    debut: '2019-06-09',
    debutNote: { ko: '2019 LPL 서머 · JD Gaming', en: 'LPL Summer 2019 · JD Gaming', ja: '2019 LPLサマー · JD Gaming', zh: '2019 LPL 夏季赛 · JD Gaming', tw: '2019 LPL 夏季賽 · JD Gaming', vi: 'LPL Mùa Hè 2019 · JD Gaming', es: 'LPL verano 2019 · JD Gaming', pt: 'LPL verão 2019 · JD Gaming', th: 'LPL ซัมเมอร์ 2019 · JD Gaming', id: 'LPL Summer 2019 · JD Gaming' },
    tier: '마스터',
    tierKey: 'MASTER',
    tierRank: '',
    lp: '5 LP',
    lpValue: 5,
    wins: 30,
    losses: 14,
    record: '30승 14패 · 승률 68%',
    best: '최고 챌린저 2,163 LP',
    opgg: 'https://op.gg/ko/lol/summoners/kr/Black-294',
    profile: 'https://ko.lol/ko/pros/kanavi/',
    statsLabel: 'OP.GG ↗',
    heroLink: { label: '선수 프로필', url: 'https://ko.lol/ko/pros/kanavi/' },
    streams: [
      { platform: 'soop', url: 'https://ch.sooplive.co.kr/kanavi27', handle: 'kanavi27' },
      { platform: 'chzzk', url: 'https://chzzk.naver.com/e351edbd85f1ebf4eb975c21179a4c43', handle: 'HLE Kanavi' }
    ],
    highlights: [
      { id: 'Ws93_VsEx-s', len: '12:39', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs T1 · 3세트', en: 'HLE vs T1 · Game 3', ja: 'HLE vs T1 第3試合', zh: 'HLE vs T1 · 第3局', tw: 'HLE vs T1 · 第3局', 'vi': 'HLE vs T1 · Ván 3', es: 'HLE vs T1 · Juego 3', pt: 'HLE vs T1 · Jogo 3', th: 'HLE vs T1 · เกมที่ 3', id: 'HLE vs T1 · Game 3' }, event: { ko: '2026 LCK 로드 투 MSI', en: '2026 LCK Road to MSI', ja: '2026 LCK ロード・トゥMSI', zh: '2026 LCK 通往 MSI', tw: '2026 LCK 通往 MSI', 'vi': 'LCK 2026 · Road to MSI', es: 'LCK 2026 Road to MSI', pt: 'LCK 2026 Road to MSI', th: 'LCK 2026 Road to MSI', id: 'LCK 2026 Road to MSI' }, tags: ['lck', 'jgl', 'carry'] , cat: 'highlight', point: { ko: '벌처럼 날아 나비처럼 쏜다', en: 'Flies like a bee, stings like a butterfly', ja: '蜂のように飛び、蝶のように刺す', zh: '像蜜蜂般飞，像蝴蝶般出击', tw: '像蜜蜂般飛，像蝴蝶般出擊', vi: 'Bay như ong, chích như bướm', es: 'Vuela como abeja, pica como mariposa', pt: 'Voa como abelha, pica como borboleta', th: 'บินเหมือนผึ้ง ต่อยเหมือนผีเสื้อ', id: 'Terbang seperti lebah, menyengat seperti kupu-kupu' } },

      { id: 'fOUtkqYy1VE', len: '10:02', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'DK vs HLE · 1세트', en: 'DK vs HLE · Game 1', ja: 'DK vs HLE 第1試合', zh: 'DK vs HLE · 第1局', tw: 'DK vs HLE · 第1局', 'vi': 'DK vs HLE · Ván 1', es: 'DK vs HLE · Juego 1', pt: 'DK vs HLE · Jogo 1', th: 'DK vs HLE · เกมที่ 1', id: 'DK vs HLE · Game 1' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: ['lck', 'jgl'] , cat: 'highlight', point: { ko: 'LPL 유학생 출신 카정 카씨', en: 'The LPL-trained jungle thief', ja: 'LPL留学帰りのジャングル泥棒', zh: 'LPL 归来的野区小偷', tw: 'LPL 歸來的野區小偷', vi: 'Kẻ cướp rừng từng học LPL', es: 'El ladrón de jungla formado en la LPL', pt: 'O ladrão de selva formado na LPL', th: 'โจรป่าจบจาก LPL', id: 'Pencuri jungle didikan LPL' } },

      { id: 'iNQxu7iC6pU', len: '10:51', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs T1 · 2세트', en: 'HLE vs T1 · Game 2', ja: 'HLE vs T1 第2試合', zh: 'HLE vs T1 · 第2局', tw: 'HLE vs T1 · 第2局', 'vi': 'HLE vs T1 · Ván 2', es: 'HLE vs T1 · Juego 2', pt: 'HLE vs T1 · Jogo 2', th: 'HLE vs T1 · เกมที่ 2', id: 'HLE vs T1 · Game 2' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: ['lck', 'jgl', 'carry'] , cat: 'highlight', point: { ko: '번개의 신, 경기를 가져오다', en: 'The god of thunder takes the game', ja: '雷神、試合を持っていく', zh: '雷神拿下比赛', tw: '雷神拿下比賽', vi: 'Thần sấm đoạt lấy ván đấu', es: 'El dios del trueno se lleva la partida', pt: 'O deus do trovão leva a partida', th: 'เทพสายฟ้าคว้าเกมไป', id: 'Dewa petir membawa pertandingan' } },

      { id: 'OUHbIAms4F4', len: '0:25', channel: 'LoL Esports', team: 'HLE', year: 2026, match: { ko: 'HLE · G2 상대 정글 장악', en: 'HLE · jungle grip vs G2', ja: 'HLE · G2戦のジャングル掌握', zh: 'HLE · 对 G2 的野区压制', tw: 'HLE · 對 G2 的野區壓制', 'vi': 'HLE · chiếm rừng trước G2', es: 'HLE · dominio de la jungla vs G2', pt: 'HLE · domínio da selva vs G2', th: 'HLE · ควบคุมป่าพบ G2', id: 'HLE · cengkeraman jungle vs G2' }, event: { ko: '2026 월드 챔피언십 · 스위스', en: 'Worlds 2026 · Swiss', ja: 'ワールズ2026 · スイス', zh: '2026 世界赛 · 瑞士轮', tw: '2026 世界大賽 · 瑞士輪', 'vi': 'Worlds 2026 · Thụy Sĩ', es: 'Mundial 2026 · Suizo', pt: 'Worlds 2026 · Suíço', th: 'Worlds 2026 · สวิส', id: 'Worlds 2026 · Swiss' }, tags: ['worlds', 'jgl', 'carry'] , cat: 'shorts', point: { ko: 'G2 정글을 폭파하다', en: 'Blowing up G2’s jungle', ja: 'G2のジャングルを爆破', zh: '炸穿 G2 野区', tw: '炸穿 G2 野區', vi: 'Cho nổ tung khu rừng của G2', es: 'Dinamita la jungla de G2', pt: 'Explode a selva da G2', th: 'ถล่มป่า G2', id: 'Meledakkan jungle G2' } },

      { id: 'pPqJXwXuSDE', len: '0:56', channel: 'LoL Esports', team: 'JDG', year: 2023, match: { ko: '카나비 · 완벽한 각도', en: 'Kanavi · the perfect angle', ja: 'Kanavi · 完璧な角度', zh: 'Kanavi · 完美角度', tw: 'Kanavi · 完美角度', 'vi': 'Kanavi · góc đánh hoàn hảo', es: 'Kanavi · el ángulo perfecto', pt: 'Kanavi · o ângulo perfeito', th: 'Kanavi · มุมที่สมบูรณ์แบบ', id: 'Kanavi · sudut sempurna' }, event: { ko: 'LoL Esports · 플레이 클립', en: 'LoL Esports · play clip', ja: 'LoL Esports · プレイクリップ', zh: 'LoL Esports · 精彩片段', tw: 'LoL Esports · 精彩片段', 'vi': 'LoL Esports · clip pha đấu', es: 'LoL Esports · clip de juego', pt: 'LoL Esports · clipe de jogada', th: 'LoL Esports · คลิปไฮไลต์', id: 'LoL Esports · klip aksi' }, tags: ['jgl', 'carry'] , cat: 'shorts', point: { ko: '언제나 완벽한 각도', en: 'Always the perfect angle', ja: 'いつでも完璧な角度', zh: '永远完美的角度', tw: '永遠完美的角度', vi: 'Lúc nào cũng đúng góc hoàn hảo', es: 'Siempre el ángulo perfecto', pt: 'Sempre o ângulo perfeito', th: 'มุมที่สมบูรณ์แบบเสมอ', id: 'Selalu sudut sempurna' } },

      { id: 'SMxpnilYSyU', len: '0:09', channel: 'LoL Esports', team: 'HLE', year: 2026, match: { ko: '카나비 · 다시 정상에', en: 'Kanavi · champion again', ja: 'Kanavi · 再び頂点へ', zh: 'Kanavi · 再度夺冠', tw: 'Kanavi · 再度奪冠', 'vi': 'Kanavi · trở lại đỉnh cao', es: 'Kanavi · campeón otra vez', pt: 'Kanavi · campeão de novo', th: 'Kanavi · แชมป์อีกครั้ง', id: 'Kanavi · juara lagi' }, event: { ko: 'MSI 2026', en: 'MSI 2026', ja: 'MSI 2026', zh: 'MSI 2026', tw: 'MSI 2026', 'vi': 'MSI 2026', es: 'MSI 2026', pt: 'MSI 2026', th: 'MSI 2026', id: 'MSI 2026' }, tags: ['msi', 'champion', 'jgl'] , cat: 'shorts', point: { ko: '다시 정상에 선 카나비', en: 'Kanavi, back on top', ja: '再び頂点へ、Kanavi', zh: '重返巅峰的 Kanavi', tw: '重返巔峰的 Kanavi', vi: 'Kanavi trở lại đỉnh', es: 'Kanavi vuelve a la cima', pt: 'Kanavi de volta ao topo', th: 'Kanavi กลับสู่ยอด', id: 'Kanavi kembali ke puncak' } },
      { id: 'oKXw1EWZ8R4', len: '11:55', channel: 'Hanwha Life Esports', team: 'HLE', year: 2026, match: { ko: '밥이나 먹을까?', en: 'Let\'s grab a bite', ja: '飯でも食おうか', zh: '一起吃个饭吧', tw: '一起吃個飯吧', 'vi': 'Đi ăn chút gì nhé?', es: 'Vamos a comer algo', pt: 'Vamos comer algo', th: 'ไปหาอะไรกินกัน', id: 'Ayo makan dulu' }, event: { ko: '한화생명 공식 유튜브', en: 'Hanwha Life official YouTube', ja: 'ハンファ生命 公式YouTube', zh: '韩华生命 官方 YouTube', tw: '韓華生命 官方 YouTube', 'vi': 'YouTube chính thức Hanwha Life', es: 'YouTube oficial de Hanwha Life', pt: 'YouTube oficial da Hanwha Life', th: 'ยูทูบทางการ Hanwha Life', id: 'YouTube resmi Hanwha Life' }, tags: [], cat: 'behind', player: 'kanavi', point: { ko: '소고기 사주는 사람을 주의하세요 — 카나비·딜라이트편', en: 'Beware the one buying beef — Kanavi & Delight', ja: '焼肉をごちそうする人に注意 — Kanavi・Delight編', zh: '小心请你吃牛肉的人 — Kanavi·Delight 篇', tw: '小心請你吃牛肉的人 — Kanavi·Delight 篇', 'vi': 'Cẩn thận người mời ăn thịt bò — Kanavi & Delight', es: 'Cuidado con quien invita carne — Kanavi y Delight', pt: 'Cuidado com quem paga a carne — Kanavi e Delight', th: 'ระวังคนเลี้ยงเนื้อ — Kanavi กับ Delight', id: 'Waspadai yang traktir daging — Kanavi & Delight' } },
      { id: 'iWW9C11UgUo', len: '10:48', channel: 'Hanwha Life Esports', team: 'HLE', year: 2026, match: { ko: 'HLE · 정글', en: 'HLE · Jungle', ja: 'HLE · ジャングル', zh: 'HLE · 打野', tw: 'HLE · 打野', 'vi': 'HLE · Đi rừng', es: 'HLE · Jungla', pt: 'HLE · Selva', th: 'HLE · ป่า', id: 'HLE · Jungle' }, event: { ko: '한화생명 공식 유튜브', en: 'Hanwha Life official YouTube', ja: 'ハンファ生命 公式YouTube', zh: '韩华生命 官方 YouTube', tw: '韓華生命 官方 YouTube', 'vi': 'YouTube chính thức Hanwha Life', es: 'YouTube oficial de Hanwha Life', pt: 'YouTube oficial da Hanwha Life', th: 'ยูทูบทางการ Hanwha Life', id: 'YouTube resmi Hanwha Life' }, tags: [], cat: 'highlight', player: 'kanavi', point: { ko: '두 개의 심장, 카버지', en: 'Two hearts, Kanavi', ja: '二つの心、Kanavi', zh: '两颗心脏，Kanavi', tw: '兩顆心臟，Kanavi', 'vi': 'Hai trái tim, Kanavi', es: 'Dos corazones, Kanavi', pt: 'Dois corações, Kanavi', th: 'สองหัวใจ Kanavi', id: 'Dua hati, Kanavi' } },
      { id: 'PfNJVJ5fRrY', len: '13:17', channel: 'Hanwha Life Esports', team: 'HLE', year: 2026, match: { ko: 'HLE · 정글', en: 'HLE · Jungle', ja: 'HLE · ジャングル', zh: 'HLE · 打野', tw: 'HLE · 打野', 'vi': 'HLE · Đi rừng', es: 'HLE · Jungla', pt: 'HLE · Selva', th: 'HLE · ป่า', id: 'HLE · Jungle' }, event: { ko: '한화생명 공식 유튜브', en: 'Hanwha Life official YouTube', ja: 'ハンファ生命 公式YouTube', zh: '韩华生命 官方 YouTube', tw: '韓華生命 官方 YouTube', 'vi': 'YouTube chính thức Hanwha Life', es: 'YouTube oficial de Hanwha Life', pt: 'YouTube oficial da Hanwha Life', th: 'ยูทูบทางการ Hanwha Life', id: 'YouTube resmi Hanwha Life' }, tags: [], cat: 'highlight', player: 'kanavi', point: { ko: '새벽 3시에 카정하는 사람이 어딨냐구', en: 'Who counter-jungles at 3 a.m.?', ja: '深夜3時にカウンタージャングルする人なんている？', zh: '谁会凌晨三点来反野？', tw: '誰會凌晨三點來反野？', 'vi': 'Ai lại đi cướp rừng lúc 3 giờ sáng chứ', es: '¿Quién invade la jungla a las 3 de la mañana?', pt: 'Quem invade a selva às 3 da manhã?', th: 'ใครไปแย่งป่าตอนตี 3 กัน', id: 'Siapa yang curi jungle jam 3 pagi?' } },
      { id: 'Ct4Rn6-TjIY', len: '15:49', channel: 'Hanwha Life Esports', team: 'HLE', year: 2026, match: { ko: 'HLE · 정글', en: 'HLE · Jungle', ja: 'HLE · ジャングル', zh: 'HLE · 打野', tw: 'HLE · 打野', 'vi': 'HLE · Đi rừng', es: 'HLE · Jungla', pt: 'HLE · Selva', th: 'HLE · ป่า', id: 'HLE · Jungle' }, event: { ko: '한화생명 공식 유튜브', en: 'Hanwha Life official YouTube', ja: 'ハンファ生命 公式YouTube', zh: '韩华生命 官方 YouTube', tw: '韓華生命 官方 YouTube', 'vi': 'YouTube chính thức Hanwha Life', es: 'YouTube oficial de Hanwha Life', pt: 'YouTube oficial da Hanwha Life', th: 'ยูทูบทางการ Hanwha Life', id: 'YouTube resmi Hanwha Life' }, tags: [], cat: 'highlight', player: 'kanavi', point: { ko: '진짜 총을 들고 오면 어떡해', en: 'What if he brings a real gun?', ja: '本物の銃を持ってきたらどうするの', zh: '真拿枪来了怎么办', tw: '真拿槍來了怎麼辦', 'vi': 'Nếu anh ta mang súng thật thì sao', es: '¿Y si trae un arma de verdad?', pt: 'E se ele trouxer uma arma de verdade?', th: 'ถ้าเขาพาปืนจริงมาล่ะ', id: 'Bagaimana kalau dia bawa senjata asli?' } },
      { id: 'rpo52x-xi8Y', len: '8:29', channel: 'LCK', team: 'JDG', year: 2023, match: { ko: 'JDG vs T1 · 4세트', en: 'JDG vs T1 · Game 4', ja: 'JDG vs T1 第4試合', zh: 'JDG vs T1 · 第4局', tw: 'JDG vs T1 · 第4局', 'vi': 'JDG vs T1 · Ván 4', es: 'JDG vs T1 · Juego 4', pt: 'JDG vs T1 · Jogo 4', th: 'JDG vs T1 · เกมที่ 4', id: 'JDG vs T1 · Game 4' }, event: { ko: '2023 MSI', en: 'MSI 2023', ja: '2023 MSI', zh: '2023 MSI', tw: '2023 MSI', 'vi': 'MSI 2023', es: 'MSI 2023', pt: 'MSI 2023', th: 'MSI 2023', id: 'MSI 2023' }, tags: [], cat: 'highlight', champ: ['wukong'], player: 'kanavi', point: { ko: '오공의 믹서기', en: 'Wukong, the blender', ja: '悟空のミキサー', zh: '悟空搅拌机', tw: '悟空攪拌機', 'vi': 'Máy xay của Wukong', es: 'Wukong, la licuadora', pt: 'Wukong, o liquidificador', th: 'Wukong เครื่องปั่น', id: 'Wukong, blender' } },
      { id: 'K_EKujzbEQw', len: '2:25', channel: 'Hanwha Life Esports', team: 'HLE', year: 2026, match: { ko: 'HLE 공식 응원가', en: 'HLE official chant', ja: 'HLE 公式応援歌', zh: 'HLE 官方应援歌', tw: 'HLE 官方應援歌', 'vi': 'Bài cổ vũ chính thức của HLE', es: 'Himno oficial de HLE', pt: 'Hino oficial da HLE', th: 'เพลงเชียร์ทางการ HLE', id: 'Lagu resmi HLE' }, event: { ko: '한화생명 공식 유튜브', en: 'Hanwha Life official YouTube', ja: 'ハンファ生命 公式YouTube', zh: '韩华生命 官方 YouTube', tw: '韓華生命 官方 YouTube', 'vi': 'YouTube chính thức Hanwha Life', es: 'YouTube oficial de Hanwha Life', pt: 'YouTube oficial da Hanwha Life', th: 'ยูทูบทางการ Hanwha Life', id: 'YouTube resmi Hanwha Life' }, tags: [], cat: 'shorts', player: 'kanavi', point: { ko: '정글의 왕 카나비 (AI 응원가)', en: 'Kanavi, king of the jungle (AI chant)', ja: 'ジャングルの王Kanavi（AI応援歌）', zh: '野区之王 Kanavi（AI 应援歌）', tw: '野區之王 Kanavi（AI 應援歌）', 'vi': 'Kanavi, vua rừng xanh (bài cổ vũ AI)', es: 'Kanavi, rey de la jungla (himno IA)', pt: 'Kanavi, rei da selva (hino de IA)', th: 'Kanavi ราชาแห่งป่า (เพลงเชียร์ AI)', id: 'Kanavi, raja jungle (lagu AI)' } },
    ],
    note: { ko: '', en: '', ja: '', zh: '', tw: '', 'vi': ''},
    official: {
      stage: { ko: 'Worlds 2026 · 5라운드', en: 'Worlds 2026 · Round 5', ja: 'Worlds 2026 · 第5ラウンド', zh: 'Worlds 2026 · 第5轮', tw: 'Worlds 2026 · 第5輪', 'vi': 'Worlds 2026 · Vòng 5', es: 'Mundial 2026 · Ronda 5', pt: 'Worlds 2026 · Rodada 5', th: 'Worlds 2026 · รอบ 5', id: 'Worlds 2026 · Ronde 5' },
      team: 'HLE', opp: 'BLG', score: '0 : 2', win: false, date: { ko: '11. 01.', en: 'Nov 1', ja: '11月1日', zh: '11月1日', tw: '11月1日', 'vi': '01/11', es: '1 nov', pt: '1 nov', th: '1 พ.ย.', id: '1 Nov' }
    },
    matches: [
      { d: '09. 11.', t: '22:15', champ: '쉬바나', role: '정글', win: true, kda: '7/1/1', dur: '15:08' },
      { d: '09. 11.', t: '21:44', champ: '키아나', role: '정글', win: true, kda: '11/2/5', dur: '22:31' },
      { d: '09. 11.', t: '21:02', champ: '바이', role: '정글', win: false, kda: '2/8/9', dur: '29:14' },
      { d: '09. 10.', t: '23:51', champ: '초가스', role: '정글', win: true, kda: '10/3/3', dur: '22:02' },
      { d: '09. 10.', t: '23:12', champ: '나피리', role: '정글', win: false, kda: '1/6/5', dur: '15:33' },
      { d: '09. 10.', t: '22:36', champ: '진', role: '원딜', win: false, kda: '11/12/10', dur: '34:11' },
      { d: '09. 10.', t: '21:55', champ: '키아나', role: '정글', win: true, kda: '20/10/11', dur: '36:04' },
      { d: '09. 10.', t: '21:12', champ: '신드라', role: '미드', win: true, kda: '11/10/10', dur: '33:26' },
      { d: '09. 09.', t: '23:40', champ: '키아나', role: '정글', win: false, kda: '8/10/2', dur: '28:19' },
      { d: '09. 09.', t: '23:05', champ: '쉬바나', role: '정글', win: false, kda: '5/6/7', dur: '23:41' },
      { d: '09. 09.', t: '22:18', champ: '키아나', role: '정글', win: true, kda: '17/10/10', dur: '39:07' },
      { d: '09. 09.', t: '21:30', champ: '리 신', role: '정글', win: false, kda: '5/9/13', dur: '34:22' }
    ],
    records: [
      { event: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, result: 'R5', set: { w: 3, l: 4 }, key: true },
      { event: { ko: 'MSI 2026', en: 'MSI 2026', ja: 'MSI 2026', zh: 'MSI 2026', tw: 'MSI 2026', 'vi': 'MSI 2026', es: 'MSI 2026', pt: 'MSI 2026', th: 'MSI 2026', id: 'MSI 2026' }, result: 'CHAMP', set: { w: 13, l: 7 } },
      { event: { ko: 'LCK 2026 Playoffs', en: 'LCK 2026 Playoffs', ja: 'LCK 2026 プレーオフ', zh: 'LCK 2026 季后赛', tw: 'LCK 2026 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, result: 'RUNNER', set: { w: 8, l: 9 } },
      { event: { ko: 'LCK 2026 정규 1-2라운드', en: 'LCK 2026 Rounds 1–2', ja: 'LCK 2026 レギュラー 1-2', zh: 'LCK 2026 常规赛 第1-2轮', tw: 'LCK 2026 例行賽 第1-2輪', 'vi': 'LCK 2026 vòng 1-2', es: 'LCK 2026 rondas 1-2', pt: 'LCK 2026 rodadas 1-2', th: 'LCK 2026 รอบ 1-2', id: 'LCK 2026 Ronde 1-2' }, result: '', set: { w: 32, l: 11 } },
      { event: { ko: 'KeSPA Cup 2026', en: 'KeSPA Cup 2026', ja: 'KeSPAカップ 2026', zh: '2026 KeSPA 杯', tw: '2026 KeSPA 盃', 'vi': 'KeSPA Cup 2026', es: 'KeSPA Cup 2026', pt: 'KeSPA Cup 2026', th: 'KeSPA Cup 2026', id: 'KeSPA Cup 2026' }, result: '', set: { w: 5, l: 3 } },
      { event: { ko: 'LCK Cup 2026', en: 'LCK Cup 2026', ja: 'LCKカップ 2026', zh: '2026 LCK 杯', tw: '2026 LCK 盃', 'vi': 'LCK Cup 2026', es: 'LCK Cup 2026', pt: 'LCK Cup 2026', th: 'LCK Cup 2026', id: 'LCK Cup 2026' }, result: '', set: { w: 5, l: 9 } }
    ],
    worlds: { stageKey: 'R5', line: { ko: 'BLG에 0:2 패배', en: 'Lost 0–2 to BLG', ja: 'BLGに0-2で敗退', zh: '0:2 负于 BLG', tw: '0:2 負於 BLG', 'vi': 'Thua BLG 0-2', es: 'Derrota 0–2 ante BLG', pt: 'Derrota por 0–2 para a BLG', th: 'แพ้ BLG 0-2', id: 'Kalah 0–2 dari BLG'}, date: { ko: '2026. 11. 01', en: 'Nov 1, 2026', ja: '2026年11月1日', zh: '2026年11月1日', tw: '2026年11月1日', 'vi': '01/11/2026', es: '1 nov 2026', pt: '1 nov 2026', th: '1 พ.ย. 2026', id: '1 Nov 2026' } }
  },
  {
    key: 'showmaker',
    nameKo: '쇼메이커',
    nameEn: 'SHOWMAKER',
    nameIntl: 'ShowMaker',
    nameJa: 'ShowMaker',
    nameZh: 'ShowMaker',
    nameTw: 'ShowMaker',
    real: '허수',
    realEn: 'Heo Su',
    realJa: 'ホ・ス',
    realZh: '许秀',
    realTw: '許秀',
    pos: 'MID',
    posKo: '미드',
    riotId: 'DK ShowMaker#KR1',
    /* 2026-12-07 수아 님 확인 — 대표 계정은 DK ShowMaker#KR1(OP.GG 686판 · 매 시즌 챌린저), MIDKING#asd 는 추가 계정 */
    accounts: [
      { riotId: 'DK ShowMaker#KR1', role: 'main', region: 'KR', tier: '다이아몬드 1', lp: '55 LP', wins: 375, losses: 308, now: true, last: '오늘' },
      { riotId: 'MIDKING#asd', role: 'alt', region: 'KR', tier: '다이아몬드 1', lp: '75 LP', wins: 278, losses: 169, last: '28일 전' },
      { riotId: 'DWG KIA#KR1', role: 'alt', region: 'KR', tier: '에메랄드 1', lp: '75 LP', wins: 31, losses: 14, last: '—' },
      { riotId: 'Sonny Hayes#722', role: 'alt', region: 'NA', tier: '다이아몬드 1', lp: '75 LP', wins: 50, losses: 13, last: '—' }
    ],
    birthday: '2000-07-22',
    debut: '2017-11-22',
    debutNote: { ko: '2017 KeSPA Cup · DAMWON Gaming', en: 'KeSPA Cup 2017 · DAMWON Gaming', ja: '2017 KeSPAカップ · DAMWON Gaming', zh: '2017 KeSPA 杯 · DAMWON Gaming', tw: '2017 KeSPA 盃 · DAMWON Gaming', vi: 'KeSPA Cup 2017 · DAMWON Gaming', es: 'KeSPA Cup 2017 · DAMWON Gaming', pt: 'KeSPA Cup 2017 · DAMWON Gaming', th: 'KeSPA Cup 2017 · DAMWON Gaming', id: 'KeSPA Cup 2017 · DAMWON Gaming' },
    tier: '다이아몬드 1',
    tierKey: 'DIAMOND',
    tierRank: 'I',
    lp: '55 LP',
    lpValue: 55,
    wins: 375,
    losses: 308,
    record: '375승 308패 · 승률 55%',
    best: '최고 챌린저 2,737 LP',
    opgg: 'https://op.gg/ko/lol/summoners/kr/DK%20ShowMaker-KR1',
    profile: 'https://ko.lol/ko/pros/showmaker/',
    statsLabel: 'OP.GG ↗',
    heroLink: { label: '선수 프로필', url: 'https://ko.lol/ko/pros/showmaker/' },
    streams: [
      { platform: 'soop', url: 'https://ch.sooplive.co.kr/showmakerr', handle: 'DK쇼메쇼메' },
      { platform: 'chzzk', url: 'https://chzzk.naver.com/07a040b24eb497dc36c31d82bc06ccc2', handle: 'DK 쇼메쇼메' }
    ],
    highlights: [
      { id: 'FG8VNBFemDg', len: '10:29', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK vs GEN · 3세트', en: 'DK vs GEN · Game 3', ja: 'DK vs GEN 第3試合', zh: 'DK vs GEN · 第3局', tw: 'DK vs GEN · 第3局', 'vi': 'DK vs GEN · Ván 3', es: 'DK vs GEN · Juego 3', pt: 'DK vs GEN · Jogo 3', th: 'DK vs GEN · เกมที่ 3', id: 'DK vs GEN · Game 3' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: ['lck', 'mid', 'carry'] , cat: 'highlight', point: { ko: '쇼 메 혹 — 한 번 속아보실?', en: 'ShowMaker’s bait — fooled you', ja: 'ショメの誘い — 引っかかった？', zh: 'ShowMaker 的诱饵 — 上当了吧', tw: 'ShowMaker 的誘餌 — 上當了吧', vi: 'ShowMaker gài bẫy — bị lừa chưa?', es: 'El cebo de ShowMaker — picaste', pt: 'A isca do ShowMaker — caiu', th: 'เหยื่อของ ShowMaker — โดนหลอกแล้ว', id: 'Umpan ShowMaker — kena deh' } },

      { id: 'SqKdQydiZKs', len: '7:31', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK vs GEN · 1세트', en: 'DK vs GEN · Game 1', ja: 'DK vs GEN 第1試合', zh: 'DK vs GEN · 第1局', tw: 'DK vs GEN · 第1局', 'vi': 'DK vs GEN · Ván 1', es: 'DK vs GEN · Juego 1', pt: 'DK vs GEN · Jogo 1', th: 'DK vs GEN · เกมที่ 1', id: 'DK vs GEN · Game 1' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: ['lck', 'mid'] , cat: 'highlight', point: { ko: '북벌 페이스리프트', en: 'A facelift for the northern campaign', ja: '北伐のフェイスリフト', zh: '北伐改款', tw: '北伐改款', vi: 'Cuộc bắc tiến lột xác', es: 'Restyling de la campaña del norte', pt: 'Reforma da campanha do norte', th: 'ปรับโฉมศึกเหนือ', id: 'Wajah baru kampanye utara' } },

      { id: 'C02yoXL62UY', len: '10:49', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK vs GEN · 2세트', en: 'DK vs GEN · Game 2', ja: 'DK vs GEN 第2試合', zh: 'DK vs GEN · 第2局', tw: 'DK vs GEN · 第2局', 'vi': 'DK vs GEN · Ván 2', es: 'DK vs GEN · Juego 2', pt: 'DK vs GEN · Jogo 2', th: 'DK vs GEN · เกมที่ 2', id: 'DK vs GEN · Game 2' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: ['lck', 'mid', 'comeback'] , cat: 'highlight', point: { ko: '1707일의 염원', en: 'A wish 1,707 days in the making', ja: '1707日目の願い', zh: '等待 1707 天的心愿', tw: '等待 1707 天的心願', vi: 'Khát vọng 1.707 ngày', es: 'Un deseo de 1.707 días', pt: 'Um desejo de 1.707 dias', th: 'ความปรารถนา 1,707 วัน', id: 'Harapan 1.707 hari' } },

      { id: 'VpNVX1aKR9g', len: '8:49', channel: 'LCK', team: 'DK', year: 2021, match: { ko: 'T1 vs DK · 4세트', en: 'T1 vs DK · Game 4', ja: 'T1 vs DK 第4試合', zh: 'T1 vs DK · 第4局', tw: 'T1 vs DK · 第4局', 'vi': 'T1 vs DK · Ván 4', es: 'T1 vs DK · Juego 4', pt: 'T1 vs DK · Jogo 4', th: 'T1 vs DK · เกมที่ 4', id: 'T1 vs DK · Game 4' }, event: { ko: '2021 월드 챔피언십 4강', en: 'Worlds 2021 Semifinals', ja: 'ワールズ2021 準決勝', zh: '2021 世界赛四强', tw: '2021 世界大賽四強', 'vi': 'Bán kết Worlds 2021', es: 'Semifinales del Mundial 2021', pt: 'Semifinais do Worlds 2021', th: 'รอบรองชนะเลิศ Worlds 2021', id: 'Semifinal Worlds 2021' }, tags: ['worlds', 'mid', 'carry', 'leblanc'] , cat: 'highlight', champ: ['leblanc'], point: { ko: '3대 800 르블랑', en: 'The 3-vs-800 LeBlanc', ja: '3対800のルブラン', zh: '3 打 800 的乐芙兰', tw: '3 打 800 的樂芙蘭', vi: 'LeBlanc 3 chọi 800', es: 'LeBlanc 3 contra 800', pt: 'LeBlanc 3 contra 800', th: 'LeBlanc 3 ต่อ 800', id: 'LeBlanc 3 lawan 800' } },

      { id: 'DyaPoq_QAO8', len: '7:51', channel: 'LCK', team: 'DK', year: 2025, match: { ko: 'DK vs BFX · 4세트', en: 'DK vs BFX · Game 4', ja: 'DK vs BFX 第4試合', zh: 'DK vs BFX · 第4局', tw: 'DK vs BFX · 第4局', 'vi': 'DK vs BFX · Ván 4', es: 'DK vs BFX · Juego 4', pt: 'DK vs BFX · Jogo 4', th: 'DK vs BFX · เกมที่ 4', id: 'DK vs BFX · Game 4' }, event: { ko: '2025 우리은행 LCK 플레이오프', en: '2025 LCK Playoffs', ja: '2025 LCK プレーオフ', zh: '2025 LCK 季后赛', tw: '2025 LCK 季後賽', 'vi': 'Playoffs LCK 2025 (Woori Bank)', es: 'Playoffs de la LCK 2025', pt: 'Playoffs da LCK 2025', th: 'เพลย์ออฟ LCK 2025', id: 'Playoff LCK 2025' }, tags: ['playoffs', 'lck', 'mid', 'carry'] , cat: 'highlight', point: { ko: '비 내리는 여름밤의 쇼메이커', en: 'ShowMaker on a rainy summer night', ja: '雨の夏の夜のShowMaker', zh: '雨夜里的 ShowMaker', tw: '雨夜裡的 ShowMaker', vi: 'ShowMaker trong đêm mưa mùa hè', es: 'ShowMaker en una noche de verano lluviosa', pt: 'ShowMaker numa noite de verão chuvosa', th: 'ShowMaker ในคืนฝนตกฤดูร้อน', id: 'ShowMaker di malam hujan musim panas' } },

      { id: 'JT8H1izxnL8', len: '3:45', channel: 'LoL Esports', team: 'DK', year: 2024, match: { ko: '쇼메이커 · 아지르 4인 궁', en: 'ShowMaker · Azir shuffle', ja: 'ショーメーカー · アジール シャッフル', zh: 'ShowMaker · 沙皇大招', tw: 'ShowMaker · 沙皇大招', 'vi': 'ShowMaker · Azir hất 4 người', es: 'ShowMaker · shuffle de Azir', pt: 'ShowMaker · shuffle de Azir', th: 'ShowMaker · Azir ชัฟเฟิล', id: 'ShowMaker · Azir shuffle' }, event: { ko: 'LoL Esports · TOP 5 PLAYS', en: 'LoL Esports · TOP 5 PLAYS', ja: 'LoL Esports · TOP 5 PLAYS', zh: 'LoL Esports · TOP 5 PLAYS', tw: 'LoL Esports · TOP 5 PLAYS', 'vi': 'LoL Esports · TOP 5 PHA HAY', es: 'LoL Esports · TOP 5 JUGADAS', pt: 'LoL Esports · TOP 5 JOGADAS', th: 'LoL Esports · 5 ไฮไลต์ยอดเยี่ยม', id: 'LoL Esports · TOP 5 AKSI' }, tags: ['mid', 'carry', 'azir'] , cat: 'highlight', champ: ['azir'], point: { ko: '아지르 4인 궁 스쿱', en: 'Azir scoops up all four', ja: 'アジールの4人ウルト', zh: '阿兹尔一 scoop 四人', tw: '阿茲爾一 scoop 四人', vi: 'Azir hốt cả bốn người', es: 'Azir se lleva a los cuatro', pt: 'Azir pega os quatro', th: 'Azir กวาดทั้งสี่', id: 'Azir menyapu empat orang' } },
      { id: 'DZPcIPDg614', len: '8:04', channel: 'Dplus KIA', team: 'DK', year: 2025, match: { ko: '쇼메이커 · 르블랑', en: 'ShowMaker · LeBlanc', ja: 'ShowMaker · ルブラン', zh: 'ShowMaker · 乐芙兰', tw: 'ShowMaker · 樂芙蘭', 'vi': 'ShowMaker · LeBlanc', es: 'ShowMaker · LeBlanc', pt: 'ShowMaker · LeBlanc', th: 'ShowMaker · LeBlanc', id: 'ShowMaker · LeBlanc' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['leblanc'], player: 'showmaker', point: { ko: 'ShowMaker 르블랑 압수', en: 'ShowMaker seizes LeBlanc', ja: 'ShowMaker ルブラン没収', zh: 'ShowMaker 没收乐芙兰', tw: 'ShowMaker 沒收樂芙蘭', 'vi': 'ShowMaker tịch thu LeBlanc', es: 'ShowMaker se queda con LeBlanc', pt: 'ShowMaker toma a LeBlanc', th: 'ShowMaker คว้า LeBlanc', id: 'ShowMaker rebut LeBlanc' } },
      { id: 'A9EPQ-LuS8Q', len: '10:51', channel: 'LCK', team: 'DK', year: 2023, match: { ko: 'DK vs NS · 2세트', en: 'DK vs NS · Game 2', ja: 'DK vs NS 第2試合', zh: 'DK vs NS · 第2局', tw: 'DK vs NS · 第2局', 'vi': 'DK vs NS · Ván 2', es: 'DK vs NS · Juego 2', pt: 'DK vs NS · Jogo 2', th: 'DK vs NS · เกมที่ 2', id: 'DK vs NS · Game 2' }, event: { ko: '2023 LCK 서머', en: '2023 LCK Summer', ja: '2023 LCK サマー', zh: '2023 LCK 夏季赛', tw: '2023 LCK 夏季賽', 'vi': 'LCK Mùa Hè 2023', es: 'LCK verano 2023', pt: 'LCK verão 2023', th: 'LCK ซัมเมอร์ 2023', id: 'LCK Summer 2023' }, tags: [], cat: 'highlight', champ: ['leblanc'], player: 'showmaker', point: { ko: '전기속성 르블랑', en: 'Electric-type LeBlanc', ja: '電気属性ルブラン', zh: '电属性乐芙兰', tw: '電屬性樂芙蘭', 'vi': 'LeBlanc hệ Điện', es: 'LeBlanc tipo eléctrico', pt: 'LeBlanc tipo elétrico', th: 'LeBlanc สายไฟฟ้า', id: 'LeBlanc tipe listrik' } },
      { id: 'poQBzdCFlY4', len: '10:38', channel: 'LCK', team: 'DK', year: 2023, match: { ko: 'HLE vs DK · 3세트', en: 'HLE vs DK · Game 3', ja: 'HLE vs DK 第3試合', zh: 'HLE vs DK · 第3局', tw: 'HLE vs DK · 第3局', 'vi': 'HLE vs DK · Ván 3', es: 'HLE vs DK · Juego 3', pt: 'HLE vs DK · Jogo 3', th: 'HLE vs DK · เกมที่ 3', id: 'HLE vs DK · Game 3' }, event: { ko: '2023 LCK 대표 선발전', en: '2023 LCK Regional Finals', ja: '2023 LCK 代表選抜戦', zh: '2023 LCK 选拔赛', tw: '2023 LCK 選拔賽', 'vi': 'Vòng loại khu vực LCK 2023', es: 'Final regional de la LCK 2023', pt: 'Final regional da LCK 2023', th: 'รอบคัดเลือก LCK 2023', id: 'Final Regional LCK 2023' }, tags: [], cat: 'highlight', champ: ['azir'], player: 'showmaker', point: { ko: '중요한 건 깎아온 아지르', en: 'What matters is the Azir pick', ja: '大事なのはアジールを取ること', zh: '重要的是拿到了阿兹尔', tw: '重要的是拿到了阿茲爾', 'vi': 'Quan trọng là Azir đã bị bào mòn', es: 'Lo importante es el Azir', pt: 'O importante é o Azir', th: 'สำคัญที่ได้ Azir มา', id: 'Yang penting Azir-nya' } },
      { id: 'DR-PinpKn4k', len: '6:20', channel: 'Dplus KIA', team: 'DK', year: 2023, match: { ko: '쇼메이커 · 신드라', en: 'ShowMaker · Syndra', ja: 'ShowMaker · シンドラ', zh: 'ShowMaker · 辛德拉', tw: 'ShowMaker · 辛德拉', 'vi': 'ShowMaker · Syndra', es: 'ShowMaker · Syndra', pt: 'ShowMaker · Syndra', th: 'ShowMaker · Syndra', id: 'ShowMaker · Syndra' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['syndra'], player: 'showmaker', point: { ko: '신드라의 악마', en: 'The Syndra demon', ja: 'シンドラの悪魔', zh: '辛德拉的恶魔', tw: '辛德拉的惡魔', 'vi': 'Ác quỷ Syndra', es: 'El demonio Syndra', pt: 'O demônio Syndra', th: 'ปีศาจ Syndra', id: 'Iblis Syndra' } },
      { id: '8buABZCVkm0', len: '7:54', channel: 'Dplus KIA', team: 'DK', year: 2023, match: { ko: '쇼메이커 · 요네', en: 'ShowMaker · Yone', ja: 'ShowMaker · ヨネ', zh: 'ShowMaker · 永恩', tw: 'ShowMaker · 永恩', 'vi': 'ShowMaker · Yone', es: 'ShowMaker · Yone', pt: 'ShowMaker · Yone', th: 'ShowMaker · Yone', id: 'ShowMaker · Yone' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['yone'], player: 'showmaker', point: { ko: '쇼메이커 요네 vs 체력 4700', en: 'ShowMaker\'s Yone vs 4,700 HP', ja: 'ShowMaker ヨネ vs HP4700', zh: 'ShowMaker 永恩 对阵 4700 血量', tw: 'ShowMaker 永恩 對陣 4700 血量', 'vi': 'Yone của ShowMaker vs 4.700 máu', es: 'El Yone de ShowMaker vs 4.700 de vida', pt: 'O Yone do ShowMaker vs 4.700 de vida', th: 'Yone ของ ShowMaker กับ HP 4,700', id: 'Yone ShowMaker vs 4.700 HP' } },
      { id: 'pJDwY28AFdg', len: '8:29', channel: 'Dplus KIA', team: 'DK', year: 2020, match: { ko: '쇼메이커 · 요네', en: 'ShowMaker · Yone', ja: 'ShowMaker · ヨネ', zh: 'ShowMaker · 永恩', tw: 'ShowMaker · 永恩', 'vi': 'ShowMaker · Yone', es: 'ShowMaker · Yone', pt: 'ShowMaker · Yone', th: 'ShowMaker · Yone', id: 'ShowMaker · Yone' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['yone'], player: 'showmaker', point: { ko: '요네로 1등 복귀하는 남자', en: 'Back to rank 1 with Yone', ja: 'ヨネで1位に戻る男', zh: '用永恩重回第一的男人', tw: '用永恩重回第一的男人', 'vi': 'Người trở lại hạng 1 bằng Yone', es: 'De vuelta al número 1 con Yone', pt: 'De volta ao número 1 com Yone', th: 'กลับไปที่ 1 ด้วย Yone', id: 'Kembali ke peringkat 1 dengan Yone' } },
      { id: '-3mbm1sNaPo', len: '7:53', channel: 'Dplus KIA', team: 'DK', year: 2023, match: { ko: '쇼메이커 · 탈리야', en: 'ShowMaker · Taliyah', ja: 'ShowMaker · タリヤ', zh: 'ShowMaker · 塔莉垭', tw: 'ShowMaker · 塔莉埡', 'vi': 'ShowMaker · Taliyah', es: 'ShowMaker · Taliyah', pt: 'ShowMaker · Taliyah', th: 'ShowMaker · Taliyah', id: 'ShowMaker · Taliyah' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['taliyah'], player: 'showmaker', point: { ko: '탈리야 무죄', en: 'Taliyah is innocent', ja: 'タリヤは無罪', zh: '塔莉垭无罪', tw: '塔莉埡無罪', 'vi': 'Taliyah vô tội', es: 'Taliyah es inocente', pt: 'Taliyah é inocente', th: 'Taliyah บริสุทธิ์', id: 'Taliyah tidak bersalah' } },
      { id: 'A-3GFd93T6Q', len: '7:28', channel: 'Dplus KIA', team: 'DK', year: 2024, match: { ko: '쇼메이커 · 탈리야', en: 'ShowMaker · Taliyah', ja: 'ShowMaker · タリヤ', zh: 'ShowMaker · 塔莉垭', tw: 'ShowMaker · 塔莉埡', 'vi': 'ShowMaker · Taliyah', es: 'ShowMaker · Taliyah', pt: 'ShowMaker · Taliyah', th: 'ShowMaker · Taliyah', id: 'ShowMaker · Taliyah' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['taliyah'], player: 'showmaker', point: { ko: '쇼메이커 탈리야? 뺏어볼게요', en: 'ShowMaker\'s Taliyah? I\'ll take it', ja: 'ShowMakerのタリヤ？もらうね', zh: 'ShowMaker 的塔莉垭？我拿走了', tw: 'ShowMaker 的塔莉埡？我拿走了', 'vi': 'Taliyah của ShowMaker? Để tôi lấy', es: '¿La Taliyah de ShowMaker? Me la quedo', pt: 'A Taliyah do ShowMaker? Vou levar', th: 'Taliyah ของ ShowMaker? ขอเอานะ', id: 'Taliyah ShowMaker? Aku ambil' } },
      { id: '9h1KC_nvLFo', len: '7:51', channel: 'Dplus KIA', team: 'DK', year: 2024, match: { ko: '쇼메이커 · 조이', en: 'ShowMaker · Zoe', ja: 'ShowMaker · ゾーイ', zh: 'ShowMaker · 佐伊', tw: 'ShowMaker · 佐伊', 'vi': 'ShowMaker · Zoe', es: 'ShowMaker · Zoe', pt: 'ShowMaker · Zoe', th: 'ShowMaker · Zoe', id: 'ShowMaker · Zoe' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['zoe'], player: 'showmaker', point: { ko: '달려라 조이', en: 'Run, Zoe', ja: '走れゾーイ', zh: '跑起来，佐伊', tw: '跑起來，佐伊', 'vi': 'Chạy đi, Zoe', es: 'Corre, Zoe', pt: 'Corre, Zoe', th: 'วิ่งเลย Zoe', id: 'Lari, Zoe' } },
      { id: 'RQ1ugn52QNg', len: '4:59', channel: 'Dplus KIA', team: 'DK', year: 2021, match: { ko: '쇼메이커 · 조이', en: 'ShowMaker · Zoe', ja: 'ShowMaker · ゾーイ', zh: 'ShowMaker · 佐伊', tw: 'ShowMaker · 佐伊', 'vi': 'ShowMaker · Zoe', es: 'ShowMaker · Zoe', pt: 'ShowMaker · Zoe', th: 'ShowMaker · Zoe', id: 'ShowMaker · Zoe' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['zoe'], player: 'showmaker', point: { ko: '조이가 타고 있어요', en: 'Zoe is riding along', ja: 'ゾーイが乗っている', zh: '佐伊骑着呢', tw: '佐伊騎著呢', 'vi': 'Zoe đang cưỡi đây', es: 'Zoe va montada', pt: 'A Zoe vem junto', th: 'Zoe ขึ้นมาด้วย', id: 'Zoe ikut naik' } },
      { id: 'xuzymvnzYZA', len: '6:46', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: '스킨 리뷰', en: 'Skin review', ja: 'スキンレビュー', zh: '皮肤测评', tw: '皮膚測評', 'vi': 'Đánh giá skin', es: 'Análisis de skin', pt: 'Análise de skin', th: 'รีวิวสกิน', id: 'Ulasan skin' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'behind', player: 'showmaker', point: { ko: '쇼메이커의 Hall of Legends: Caps 스킨 리뷰', en: 'ShowMaker reviews the Caps Hall of Legends skin', ja: 'ShowMakerのHall of Legends：Capsスキンレビュー', zh: 'ShowMaker 的名人堂 Caps 皮肤测评', tw: 'ShowMaker 的名人堂 Caps 皮膚測評', 'vi': 'ShowMaker đánh giá skin Caps Hall of Legends', es: 'ShowMaker analiza la skin de Caps del Hall of Legends', pt: 'ShowMaker analisa a skin do Caps do Hall of Legends', th: 'ShowMaker รีวิวสกิน Caps Hall of Legends', id: 'ShowMaker mengulas skin Caps Hall of Legends' } },
      { id: 'yN3IV2hq3U8', len: '4:46', channel: 'Dplus KIA', team: 'DK', year: 2025, match: { ko: '승리의 딮터뷰 vs DRX', en: 'DK Interview after DRX', ja: '勝利のディクインタビュー vs DRX', zh: '胜利专访 vs DRX', tw: '勝利專訪 vs DRX', 'vi': 'Phỏng vấn DK sau trận thắng DRX', es: 'Entrevista DK tras DRX', pt: 'Entrevista DK após a DRX', th: 'สัมภาษณ์ DK หลังพบ DRX', id: 'Wawancara DK usai DRX' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'behind', player: 'showmaker', point: { ko: '쇼메이커 600전 · 경사났네', en: 'ShowMaker\'s 600th game', ja: 'ShowMaker 600試合', zh: 'ShowMaker 第600场', tw: 'ShowMaker 第600場', 'vi': 'Trận thứ 600 của ShowMaker', es: 'El partido 600 de ShowMaker', pt: 'O jogo 600 do ShowMaker', th: 'เกมที่ 600 ของ ShowMaker', id: 'Game ke-600 ShowMaker' } },
      { id: '8o6b3ODQdBs', len: '9:36', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'DK 비하인드', en: 'DK behind', ja: 'DK 舞台裏', zh: 'DK 花絮', tw: 'DK 花絮', 'vi': 'Hậu trường DK', es: 'DK por dentro', pt: 'DK por dentro', th: 'เบื้องหลัง DK', id: 'DK di balik layar' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'behind', player: 'showmaker', point: { ko: '쇼메이커·제우스의 컵케이크 소동', en: 'ShowMaker, Zeus and the cupcake caper', ja: 'ShowMakerとZeusのカップケーキ騒動', zh: 'ShowMaker 与 Zeus 的纸杯蛋糕风波', tw: 'ShowMaker 與 Zeus 的紙杯蛋糕風波', 'vi': 'ShowMaker, Zeus và vụ bánh cupcake', es: 'ShowMaker, Zeus y el lío de las cupcakes', pt: 'ShowMaker, Zeus e a confusão dos cupcakes', th: 'ShowMaker, Zeus กับเรื่องวุ่นคัพเค้ก', id: 'ShowMaker, Zeus dan kehebohan cupcake' } },
      { id: '9z6bBAjg4EQ', len: '9:31', channel: 'LCK', team: 'DK', year: 2021, match: { ko: 'DWG KIA vs T1 · 결승', en: 'DWG KIA vs T1 · Final', ja: 'DWG KIA vs T1 決勝', zh: 'DWG KIA vs T1 · 决赛', tw: 'DWG KIA vs T1 · 決賽', 'vi': 'DWG KIA vs T1 · Chung kết', es: 'DWG KIA vs T1 · Gran Final', pt: 'DWG KIA vs T1 · Grande Final', th: 'DWG KIA vs T1 · รอบชิง', id: 'DWG KIA vs T1 · Final' }, event: { ko: '2021 LCK 서머', en: '2021 LCK Summer', ja: '2021 LCK サマー', zh: '2021 LCK 夏季赛', tw: '2021 LCK 夏季賽', 'vi': 'LCK Mùa Hè 2021', es: 'LCK verano 2021', pt: 'LCK verão 2021', th: 'LCK ซัมเมอร์ 2021', id: 'LCK Summer 2021' }, tags: [], cat: 'highlight', player: 'showmaker', point: { ko: 'MAKER — 서머 결승의 주인공', en: 'MAKER — the summer final\'s hero', ja: 'MAKER — サマー決勝の主役', zh: 'MAKER — 夏季决赛的主角', tw: 'MAKER — 夏季決賽的主角', 'vi': 'MAKER — người hùng chung kết Mùa Hè', es: 'MAKER — el héroe de la final de verano', pt: 'MAKER — o herói da final de verão', th: 'MAKER — ฮีโร่รอบชิงฤดูร้อน', id: 'MAKER — pahlawan final musim panas' } },
    ],
    note: { ko: '', en: '', ja: '', zh: '', tw: '', 'vi': '', es: '', pt: '', th: '', id: '' },
    official: {
      stage: { ko: 'Worlds 2026 · 8강', en: 'Worlds 2026 · Quarterfinals', ja: 'Worlds 2026 · ベスト8', zh: 'Worlds 2026 · 八强', tw: 'Worlds 2026 · 八強', 'vi': 'Worlds 2026 · Tứ kết', es: 'Mundial 2026 · Cuartos de final', pt: 'Worlds 2026 · Quartas de final', th: 'Worlds 2026 · รอบ 8 ทีม', id: 'Worlds 2026 · Perempat final' },
      team: 'DK', opp: 'BLG', score: '0 : 3', win: false, date: { ko: '11. 06.', en: 'Nov 6', ja: '11月6日', zh: '11月6日', tw: '11月6日', 'vi': '06/11', es: '6 nov', pt: '6 nov', th: '6 พ.ย.', id: '6 Nov' }
    },
    matches: [
      { d: '11. 04.', t: '22:31', champ: '사일러스', role: '미드', win: false, kda: '5/9/8', dur: '24:12', srv: 'NA' },
      { d: '11. 04.', t: '21:58', champ: '니달리', role: '미드', win: true, kda: '9/1/6', dur: '16:04', srv: 'NA' },
      { d: '11. 04.', t: '21:02', champ: '사일러스', role: '미드', win: false, kda: '15/3/14', dur: '38:21', srv: 'NA' },
      { d: '11. 04.', t: '20:11', champ: '요네', role: '미드', win: true, kda: '11/2/4', dur: '15:33', srv: 'NA' },
      { d: '10. 15.', t: '23:20', champ: '요릭', role: '미드', win: true, kda: '5/2/9', dur: '22:18' },
      { d: '10. 15.', t: '22:41', champ: '사일러스', role: '미드', win: false, kda: '6/4/3', dur: '21:02' },
      { d: '10. 14.', t: '23:52', champ: '밀리오', role: '서폿', win: false, kda: '2/5/25', dur: '32:40' },
      { d: '10. 14.', t: '22:38', champ: '로크', role: '미드', win: false, kda: '7/5/7', dur: '25:10' },
      { d: '10. 13.', t: '23:41', champ: '스웨인', role: '미드', win: true, kda: '10/5/11', dur: '22:35' },
      { d: '10. 13.', t: '22:57', champ: '사일러스', role: '미드', win: true, kda: '7/5/9', dur: '23:04' },
      { d: '10. 13.', t: '22:04', champ: '갈리오', role: '미드', win: true, kda: '11/0/7', dur: '19:26', perfect: true },
      { d: '10. 13.', t: '21:12', champ: '르블랑', role: '미드', win: true, kda: '11/6/12', dur: '33:10' }
    ],
    records: [
      { event: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, result: 'QF', set: { w: 4, l: 3 }, key: true },
      { event: { ko: 'EWC 2026', en: 'EWC 2026', ja: 'EWC 2026', zh: 'EWC 2026', tw: 'EWC 2026', 'vi': 'EWC 2026', es: 'EWC 2026', pt: 'EWC 2026', th: 'EWC 2026', id: 'EWC 2026' }, result: '', set: { w: 11, l: 3 } },
      { event: { ko: 'LCK 2026 Playoffs', en: 'LCK 2026 Playoffs', ja: 'LCK 2026 プレーオフ', zh: 'LCK 2026 季后赛', tw: 'LCK 2026 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, result: '', set: { w: 7, l: 9 } },
      { event: { ko: 'LCK 2026 정규 1-2라운드', en: 'LCK 2026 Rounds 1–2', ja: 'LCK 2026 レギュラー 1-2', zh: 'LCK 2026 常规赛 第1-2轮', tw: 'LCK 2026 例行賽 第1-2輪', 'vi': 'LCK 2026 vòng 1-2', es: 'LCK 2026 rondas 1-2', pt: 'LCK 2026 rodadas 1-2', th: 'LCK 2026 รอบ 1-2', id: 'LCK 2026 Ronde 1-2' }, result: '', set: { w: 24, l: 18 } },
      { event: { ko: 'LCK Cup 2026', en: 'LCK Cup 2026', ja: 'LCKカップ 2026', zh: '2026 LCK 杯', tw: '2026 LCK 盃', 'vi': 'LCK Cup 2026', es: 'LCK Cup 2026', pt: 'LCK Cup 2026', th: 'LCK Cup 2026', id: 'LCK Cup 2026' }, result: '', set: { w: 18, l: 17 } },
      { event: { ko: 'LCK 2026 정규 3-4라운드', en: 'LCK 2026 Rounds 3–4', ja: 'LCK 2026 レギュラー 3-4', zh: 'LCK 2026 常规赛 第3-4轮', tw: 'LCK 2026 例行賽 第3-4輪', 'vi': 'LCK 2026 vòng 3-4', es: 'LCK 2026 rondas 3-4', pt: 'LCK 2026 rodadas 3-4', th: 'LCK 2026 รอบ 3-4', id: 'LCK 2026 Ronde 3-4' }, result: '', set: { w: 11, l: 8 } }
    ],
    worlds: { stageKey: 'QF', line: { ko: 'BLG에 0:3 패배', en: 'Lost 0–3 to BLG', ja: 'BLGに0-3で敗退', zh: '0:3 负于 BLG', tw: '0:3 負於 BLG', 'vi': 'Thua BLG 0-3', es: 'Derrota 0–3 ante BLG', pt: 'Derrota por 0–3 para a BLG', th: 'แพ้ BLG 0-3', id: 'Kalah 0–3 dari BLG'}, date: { ko: '2026. 11. 06', en: 'Nov 6, 2026', ja: '2026年11月6日', zh: '2026年11月6日', tw: '2026年11月6日', 'vi': '06/11/2026', es: '6 nov 2026', pt: '6 nov 2026', th: '6 พ.ย. 2026', id: '6 Nov 2026' } }
  },
  {
    key: 'smash',
    nameKo: '스매쉬',
    nameEn: 'SMASH',
    nameIntl: 'Smash',
    nameJa: 'Smash',
    nameZh: 'Smash',
    nameTw: 'Smash',
    real: '신금재',
    realEn: 'Shin Geum-jae',
    realJa: 'シン・クムジェ',
    realZh: '申锦财',
    realTw: '申錦財',
    pos: 'BOT',
    posKo: '원딜',
    riotId: 'Smash#KR2',
    accounts: [
      { riotId: 'Smash#KR2', role: 'alt', region: 'KR', tier: '마스터', lp: '350 LP', wins: 83, losses: 41, now: true, last: '오늘 02:31' },
      { riotId: 'DK Smash#KR7', role: 'main', region: 'KR', tier: '다이아몬드 1', lp: '75 LP', wins: 458, losses: 409, last: '2개월 전' },
      { riotId: '사옥 지박령#KR4', role: 'alt', region: 'KR', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' },
      { riotId: '123321#KR12', role: 'alt', region: 'NA', tier: '마스터', lp: '427 LP', wins: 67, losses: 20, last: '—' }
    ],
    birthday: '2006-07-20',
    debut: '2025-01-24',
    debutNote: { ko: '2025 LCK 컵 · T1 1군 데뷔', en: 'LCK Cup 2025 · T1 main-roster debut', ja: '2025 LCKカップ · T1 1軍デビュー', zh: '2025 LCK 杯 · T1 一队出道', tw: '2025 LCK 盃 · T1 一隊出道', vi: 'LCK Cup 2025 · ra mắt đội chính T1', es: 'LCK Cup 2025 · debut con el primer equipo de T1', pt: 'LCK Cup 2025 · estreia no time principal da T1', th: 'LCK Cup 2025 · เดบิวต์ชุดใหญ่ T1', id: 'LCK Cup 2025 · debut tim utama T1' },
    tier: '마스터',
    tierKey: 'MASTER',
    tierRank: '',
    lp: '350 LP',
    lpValue: 350,
    wins: 83,
    losses: 41,
    record: '83승 41패 · 승률 67%',
    best: '최고 챌린저 2,677 LP',
    opgg: 'https://op.gg/ko/lol/summoners/kr/Smash-KR2',
    profile: 'https://ko.lol/ko/pros/smash/',
    statsLabel: 'OP.GG ↗',
    heroLink: { label: '선수 프로필', url: 'https://ko.lol/ko/pros/smash/' },
    streams: [
      { platform: 'soop', url: 'https://ch.sooplive.co.kr/tlsrmawo', handle: 'Dplus KIA ADC 스매쉬' },
      { platform: 'chzzk', url: 'https://chzzk.naver.com/44aa27b0df5175323fac934acdff1ed5', handle: 'DK 스매쉬1' }
    ],
    highlights: [
      { id: 'uxnXy7SFMsY', len: '7:21', channel: 'LCK', team: 'T1', year: 2025, match: { ko: 'T1 vs KT · 3세트', en: 'T1 vs KT · Game 3', ja: 'T1 vs KT 第3試合', zh: 'T1 vs KT · 第3局', tw: 'T1 vs KT · 第3局', 'vi': 'T1 vs KT · Ván 3', es: 'T1 vs KT · Juego 3', pt: 'T1 vs KT · Jogo 3', th: 'T1 vs KT · เกมที่ 3', id: 'T1 vs KT · Game 3' }, event: { ko: '2025 LCK 컵', en: '2025 LCK Cup', ja: '2025 LCKカップ', zh: '2025 LCK 杯', tw: '2025 LCK 盃', 'vi': 'LCK Cup 2025', es: 'LCK Cup 2025', pt: 'LCK Cup 2025', th: 'LCK Cup 2025', id: 'LCK Cup 2025' }, tags: ['lckcup', 'adc'] , cat: 'highlight', point: { ko: '불꽃 스매쉬', en: 'Flame Smash', ja: '炎のSmash', zh: '火焰 Smash', tw: '火焰 Smash', vi: 'Smash rực lửa', es: 'Smash en llamas', pt: 'Smash em chamas', th: 'Smash เปลวไฟ', id: 'Smash Api' } },

      { id: 'BxU5zVPnMiU', len: '9:33', channel: 'LCK', team: 'T1', year: 2025, match: { ko: 'T1 vs GEN · 1세트', en: 'T1 vs GEN · Game 1', ja: 'T1 vs GEN 第1試合', zh: 'T1 vs GEN · 第1局', tw: 'T1 vs GEN · 第1局', 'vi': 'T1 vs GEN · Ván 1', es: 'T1 vs GEN · Juego 1', pt: 'T1 vs GEN · Jogo 1', th: 'T1 vs GEN · เกมที่ 1', id: 'T1 vs GEN · Game 1' }, event: { ko: '2025 LCK 컵 · 신인왕 등장', en: '2025 LCK Cup · rookie debut', ja: '2025 LCKカップ · 新人王登場', zh: '2025 LCK 杯 · 新人王登场', tw: '2025 LCK 盃 · 新人王登場', 'vi': 'LCK Cup 2025 · tân binh xuất hiện', es: 'LCK Cup 2025 · debut del novato', pt: 'LCK Cup 2025 · estreia do novato', th: 'LCK Cup 2025 · เดบิวต์รุกกี้', id: 'LCK Cup 2025 · debut rookie' }, tags: ['lckcup', 'rookie', 'debut', 'adc'] , cat: 'highlight', point: { ko: '신인 금재, 등장', en: 'Rookie Keum-jae has arrived', ja: '新人クムジェ、登場', zh: '新人锦财登场', tw: '新人錦財登場', vi: 'Tân binh Geum-jae xuất hiện', es: 'Llega el novato Keum-jae', pt: 'O novato Keum-jae chegou', th: 'คึมแจรุกกี้มาแล้ว', id: 'Pemain baru Keum-jae muncul' } },

      { id: '6qYVK6DGkrU', len: '3:28', channel: 'LoL Esports', team: 'T1', year: 2025, match: { ko: '스매쉬 · T1 신인왕', en: 'Smash · T1 rookie', ja: 'Smash · T1新人', zh: 'Smash · T1 新人', tw: 'Smash · T1 新人', 'vi': 'Smash · tân binh T1', es: 'Smash · novato de T1', pt: 'Smash · novato da T1', th: 'Smash · รุกกี้ T1', id: 'Smash · rookie T1' }, event: { ko: 'LoL Esports · TOP 5 PLAYS', en: 'LoL Esports · TOP 5 PLAYS', ja: 'LoL Esports · TOP 5 PLAYS', zh: 'LoL Esports · TOP 5 PLAYS', tw: 'LoL Esports · TOP 5 PLAYS', 'vi': 'LoL Esports · TOP 5 PHA HAY', es: 'LoL Esports · TOP 5 JUGADAS', pt: 'LoL Esports · TOP 5 JOGADAS', th: 'LoL Esports · 5 ไฮไลต์ยอดเยี่ยม', id: 'LoL Esports · TOP 5 AKSI' }, tags: ['rookie', 'adc', 'carry'] , cat: 'highlight', point: { ko: 'T1 신인왕의 스머프 모드', en: 'T1\'s rookie goes smurf mode', ja: 'T1新人王のスマーフモード', zh: 'T1 新人王的虐菜模式', tw: 'T1 新人王的虐菜模式', vi: 'Tân binh T1 bật chế độ smurf', es: 'El novato de T1 en modo smurf', pt: 'O novato da T1 em modo smurf', th: 'รุกกี้ T1 โหมดสเมิร์ฟ', id: 'Rookie T1 mode smurf' } },

      { id: '2JCbasoSUrY', len: '0:26', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK · 월즈 1호 펜타킬', en: 'DK · first pentakill of Worlds', ja: 'DK · ワールズ第1号ペンタキル', zh: 'DK · 世界赛首个五杀', tw: 'DK · 世界大賽首個五殺', 'vi': 'DK · pentakill đầu tiên ở Worlds', es: 'DK · primera pentakill del Mundial', pt: 'DK · primeira pentakill do Worlds', th: 'DK · เพนต้าคิลแรกของ Worlds', id: 'DK · pentakill pertama Worlds' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: 'ワールズ2026', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: ['worlds', 'pentakill', 'adc'] , cat: 'highlight', point: { ko: '월즈 1호 펜타킬', en: 'The first pentakill of Worlds', ja: 'ワールズ第1号ペンタキル', zh: '世界赛首记五杀', tw: '世界大賽首記五殺', vi: 'Pentakill đầu tiên của Worlds', es: 'La primera pentakill del Mundial', pt: 'A primeira pentakill do Worlds', th: 'เพนต้าคิลแรกของ Worlds', id: 'Pentakill pertama Worlds' } },

      { id: 'yfC5vSjiJos', len: '13:27', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'MKOI vs DK · 1세트', en: 'MKOI vs DK · Game 1', ja: 'MKOI vs DK 第1試合', zh: 'MKOI vs DK · 第1局', tw: 'MKOI vs DK · 第1局', 'vi': 'MKOI vs DK · Ván 1', es: 'MKOI vs DK · Juego 1', pt: 'MKOI vs DK · Jogo 1', th: 'MKOI vs DK · เกมที่ 1', id: 'MKOI vs DK · Game 1' }, event: { ko: '2026 월드 챔피언십 · 스위스', en: 'Worlds 2026 · Swiss', ja: 'ワールズ2026 · スイス', zh: '2026 世界赛 · 瑞士轮', tw: '2026 世界大賽 · 瑞士輪', 'vi': 'Worlds 2026 · Thụy Sĩ', es: 'Mundial 2026 · Suizo', pt: 'Worlds 2026 · Suíço', th: 'Worlds 2026 · สวิส', id: 'Worlds 2026 · Swiss' }, tags: ['worlds', 'adc'] , cat: 'highlight', point: { ko: '‘한방’ 치료', en: 'The one-shot cure', ja: '‘一発’治療', zh: '“一针见效”', tw: '“一針見效”', vi: 'Liệu pháp ‘một đòn’', es: 'La cura de un solo golpe', pt: 'A cura de um golpe só', th: 'รักษาด้วยการช็อตเดียว', id: 'Obat satu pukulan' } },

      { id: '99lMm4kPg0o', len: '11:54', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'BLG vs DK · 3세트', en: 'BLG vs DK · Game 3', ja: 'BLG vs DK 第3試合', zh: 'BLG vs DK · 第3局', tw: 'BLG vs DK · 第3局', 'vi': 'BLG vs DK · Ván 3', es: 'BLG vs DK · Juego 3', pt: 'BLG vs DK · Jogo 3', th: 'BLG vs DK · เกมที่ 3', id: 'BLG vs DK · Game 3' }, event: { ko: '2026 월드 챔피언십 · 8강', en: 'Worlds 2026 · Quarterfinals', ja: 'ワールズ2026 · 準々決勝', zh: '2026 世界赛 · 八强', tw: '2026 世界大賽 · 八強', 'vi': 'Worlds 2026 · Tứ kết', es: 'Mundial 2026 · Cuartos de final', pt: 'Worlds 2026 · Quartas de final', th: 'Worlds 2026 · รอบ 8 ทีม', id: 'Worlds 2026 · Perempat final' }, tags: ['worlds', 'adc', 'carry'] , cat: 'highlight', point: { ko: 'Thank you, DK — 8강 마지막 세트', en: 'Thank you, DK — the last set of the quarters', ja: 'Thank you, DK — 準々決勝ラストセット', zh: 'Thank you, DK — 八强最后一场', tw: 'Thank you, DK — 八強最後一場', vi: 'Cảm ơn DK — ván cuối tứ kết', es: 'Gracias, DK — el último set de cuartos', pt: 'Obrigado, DK — o último set das quartas', th: 'ขอบคุณ DK — เซ็ตสุดท้ายของรอบ 8 ทีม', id: 'Terima kasih, DK — set terakhir perempat final' } },
      { id: '-EQGPgySTHo', len: '9:08', channel: 'T1', team: 'T1', year: 2025, match: { ko: 'T1 · 원딜', en: 'T1 · ADC', ja: 'T1 · ADC', zh: 'T1 · 下路', tw: 'T1 · 下路', 'vi': 'T1 · Xạ thủ', es: 'T1 · Tirador', pt: 'T1 · Atirador', th: 'T1 · แครี่', id: 'T1 · ADC' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', player: 'smash', point: { ko: '금제리의 대상혁 레이드', en: 'Smash\'s raid on Sang-hyeok', ja: 'Smashのサンヒョク討伐', zh: 'Smash 突袭相赫', tw: 'Smash 突襲相赫', 'vi': 'Geum-jae đột kích Sang-hyeok', es: 'La incursión de Smash contra Sang-hyeok', pt: 'A investida de Smash contra Sang-hyeok', th: 'Smash บุกใส่ซังฮยอก', id: 'Serangan Smash ke Sang-hyeok' } },
      { id: 'PMuVcONoenQ', len: '8:47', channel: 'T1', team: 'T1', year: 2025, match: { ko: '스매쉬 · 원딜', en: 'Smash · ADC', ja: 'Smash · ADC', zh: 'Smash · 下路', tw: 'Smash · 下路', 'vi': 'Smash · Xạ thủ', es: 'Smash · Tirador', pt: 'Smash · Atirador', th: 'Smash · แครี่', id: 'Smash · ADC' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', player: 'smash', point: { ko: '어떤 걸로 맞을래?', en: 'Which one do you want to get hit by?', ja: 'どれで殴られたい？', zh: '你想被哪个打中？', tw: '你想被哪個打中？', 'vi': 'Muốn ăn đòn nào?', es: '¿Con cuál quieres que te dé?', pt: 'Com qual você quer levar?', th: 'อยากโดนอันไหนดี', id: 'Mau kena yang mana?' } },
      { id: 'O6dSbAVUSjQ', len: '12:36', channel: 'T1', team: 'T1', year: 2025, match: { ko: '스매쉬 · 원딜', en: 'Smash · ADC', ja: 'Smash · ADC', zh: 'Smash · 下路', tw: 'Smash · 下路', 'vi': 'Smash · Xạ thủ', es: 'Smash · Tirador', pt: 'Smash · Atirador', th: 'Smash · แครี่', id: 'Smash · ADC' }, event: { ko: 'T1 공식 유튜브', en: 'T1 official YouTube', ja: 'T1 公式YouTube', zh: 'T1 官方 YouTube', tw: 'T1 官方 YouTube', 'vi': 'YouTube chính thức T1', es: 'YouTube oficial de T1', pt: 'YouTube oficial da T1', th: 'ยูทูบทางการ T1', id: 'YouTube resmi T1' }, tags: [], cat: 'highlight', player: 'smash', point: { ko: '금재네 꼬치집 오픈', en: 'Smash\'s skewer shop opens', ja: 'クムジェの串焼き屋オープン', zh: '锦财的烤串店开业', tw: '錦財的烤串店開業', 'vi': 'Quán xiên của Geum-jae khai trương', es: 'Abre la parrilla de Smash', pt: 'Abre o churrasquinho do Smash', th: 'ร้านปิ้งของคึมแจเปิดแล้ว', id: 'Warung sate Smash buka' } },
      { id: 'S5JIQSBaZnQ', len: '11:07', channel: 'LCK', team: 'T1', year: 2025, match: { ko: 'T1 vs GEN · 3세트', en: 'T1 vs GEN · Game 3', ja: 'T1 vs GEN 第3試合', zh: 'T1 vs GEN · 第3局', tw: 'T1 vs GEN · 第3局', 'vi': 'T1 vs GEN · Ván 3', es: 'T1 vs GEN · Juego 3', pt: 'T1 vs GEN · Jogo 3', th: 'T1 vs GEN · เกมที่ 3', id: 'T1 vs GEN · Game 3' }, event: { ko: '2025 LCK 컵', en: '2025 LCK Cup', ja: '2025 LCKカップ', zh: '2025 LCK 杯', tw: '2025 LCK 盃', 'vi': 'LCK Cup 2025', es: 'LCK Cup 2025', pt: 'LCK Cup 2025', th: 'LCK Cup 2025', id: 'LCK Cup 2025' }, tags: [], cat: 'highlight', player: 'smash', point: { ko: 'T1 갈리오', en: 'T1\'s Galio', ja: 'T1のガリオ', zh: 'T1 的加里奥', tw: 'T1 的加里奧', 'vi': 'Galio của T1', es: 'El Galio de T1', pt: 'O Galio da T1', th: 'Galio ของ T1', id: 'Galio T1' } },
    ],
    note: { ko: '', en: '', ja: '', zh: '', tw: '', 'vi': ''},
    official: {
      stage: { ko: 'Worlds 2026 · 8강', en: 'Worlds 2026 · Quarterfinals', ja: 'Worlds 2026 · ベスト8', zh: 'Worlds 2026 · 八强', tw: 'Worlds 2026 · 八強', 'vi': 'Worlds 2026 · Tứ kết', es: 'Mundial 2026 · Cuartos de final', pt: 'Worlds 2026 · Quartas de final', th: 'Worlds 2026 · รอบ 8 ทีม', id: 'Worlds 2026 · Perempat final' },
      team: 'DK', opp: 'BLG', score: '0 : 3', win: false, date: { ko: '11. 06.', en: 'Nov 6', ja: '11月6日', zh: '11月6日', tw: '11月6日', 'vi': '06/11', es: '6 nov', pt: '6 nov', th: '6 พ.ย.', id: '6 Nov' }
    },
    matches: [
      { d: '11. 24.', t: '22:41', champ: '자르반 4세', role: '정글', win: true, kda: '14/2/16', dur: '29:18' },
      { d: '11. 24.', t: '21:52', champ: '애쉬', role: '원딜', win: false, kda: '4/9/7', dur: '23:04' },
      { d: '11. 24.', t: '21:08', champ: '빅토르', role: '미드', win: true, kda: '14/6/8', dur: '40:12' },
      { d: '11. 24.', t: '20:14', champ: '카이사', role: '원딜', win: true, kda: '18/5/6', dur: '33:29' },
      { d: '11. 24.', t: '19:31', champ: '이즈리얼', role: '원딜', win: true, kda: '5/4/6', dur: '26:06' },
      { d: '11. 24.', t: '18:44', champ: '징크스', role: '원딜', win: true, kda: '4/2/6', dur: '18:22' },
      { d: '11. 21.', t: '23:12', champ: '징크스', role: '원딜', win: true, kda: '8/4/14', dur: '28:40' }
    ],
    records: [
      { event: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, result: 'QF', set: { w: 4, l: 3 }, key: true },
      { event: { ko: 'EWC 2026', en: 'EWC 2026', ja: 'EWC 2026', zh: 'EWC 2026', tw: 'EWC 2026', 'vi': 'EWC 2026', es: 'EWC 2026', pt: 'EWC 2026', th: 'EWC 2026', id: 'EWC 2026' }, result: '', set: { w: 11, l: 3 } },
      { event: { ko: 'LCK 2026 Playoffs', en: 'LCK 2026 Playoffs', ja: 'LCK 2026 プレーオフ', zh: 'LCK 2026 季后赛', tw: 'LCK 2026 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, result: '', set: { w: 7, l: 9 } },
      { event: { ko: 'LCK 2026 정규 1-2라운드', en: 'LCK 2026 Rounds 1–2', ja: 'LCK 2026 レギュラー 1-2', zh: 'LCK 2026 常规赛 第1-2轮', tw: 'LCK 2026 例行賽 第1-2輪', 'vi': 'LCK 2026 vòng 1-2', es: 'LCK 2026 rondas 1-2', pt: 'LCK 2026 rodadas 1-2', th: 'LCK 2026 รอบ 1-2', id: 'LCK 2026 Ronde 1-2' }, result: '', set: { w: 24, l: 18 } },
      { event: { ko: 'LCK Cup 2026', en: 'LCK Cup 2026', ja: 'LCKカップ 2026', zh: '2026 LCK 杯', tw: '2026 LCK 盃', 'vi': 'LCK Cup 2026', es: 'LCK Cup 2026', pt: 'LCK Cup 2026', th: 'LCK Cup 2026', id: 'LCK Cup 2026' }, result: '', set: { w: 18, l: 17 } },
      { event: { ko: 'LCK 2026 정규 3-4라운드', en: 'LCK 2026 Rounds 3–4', ja: 'LCK 2026 レギュラー 3-4', zh: 'LCK 2026 常规赛 第3-4轮', tw: 'LCK 2026 例行賽 第3-4輪', 'vi': 'LCK 2026 vòng 3-4', es: 'LCK 2026 rondas 3-4', pt: 'LCK 2026 rodadas 3-4', th: 'LCK 2026 รอบ 3-4', id: 'LCK 2026 Ronde 3-4' }, result: '', set: { w: 11, l: 8 } }
    ],
    worlds: { stageKey: 'QF', line: { ko: 'BLG에 0:3 패배', en: 'Lost 0–3 to BLG', ja: 'BLGに0-3で敗退', zh: '0:3 负于 BLG', tw: '0:3 負於 BLG', 'vi': 'Thua BLG 0-3', es: 'Derrota 0–3 ante BLG', pt: 'Derrota por 0–3 para a BLG', th: 'แพ้ BLG 0-3', id: 'Kalah 0–3 dari BLG'}, date: { ko: '2026. 11. 06', en: 'Nov 6, 2026', ja: '2026年11月6日', zh: '2026年11月6日', tw: '2026年11月6日', 'vi': '06/11/2026', es: '6 nov 2026', pt: '6 nov 2026', th: '6 พ.ย. 2026', id: '6 Nov 2026' } }
  },
  {
    key: 'delight',
    nameKo: '딜라이트',
    nameEn: 'DELIGHT',
    nameIntl: 'Delight',
    nameJa: 'Delight',
    nameZh: 'Delight',
    nameTw: 'Delight',
    real: '유환중',
    realEn: 'Yoo Hwan-joong',
    realJa: 'ユ・ファンジュン',
    realZh: '刘焕中',
    realTw: '劉煥中',
    pos: 'SUP',
    posKo: '서폿',
    riotId: '죽각딜#KR02',
    accounts: [
      { riotId: '죽각딜#KR02', role: 'main', region: 'KR', tier: '다이아몬드 1', lp: '75 LP', wins: 439, losses: 381, now: true, last: '47일 전' },
      { riotId: '2026sup1#111', role: 'alt', region: 'NA', tier: '다이아몬드 1', lp: '75 LP', wins: 41, losses: 15, last: '—' },
      { riotId: 'Delight11#kor', role: 'alt', region: 'EUW', tier: '언랭크', lp: '', wins: null, losses: null, last: '—' }
    ],
    birthday: '2002-09-12',
    debut: '2021-01-15',
    debutNote: { ko: '2021 LCK 스프링 · Fredit BRION', en: 'LCK Spring 2021 · Fredit BRION', ja: '2021 LCKスプリング · Fredit BRION', zh: '2021 LCK 春季赛 · Fredit BRION', tw: '2021 LCK 春季賽 · Fredit BRION', vi: 'LCK Mùa Xuân 2021 · Fredit BRION', es: 'LCK primavera 2021 · Fredit BRION', pt: 'LCK primavera 2021 · Fredit BRION', th: 'LCK สปริง 2021 · Fredit BRION', id: 'LCK Spring 2021 · Fredit BRION' },
    tier: '다이아몬드 1',
    tierKey: 'DIAMOND',
    tierRank: 'I',
    lp: '75 LP',
    lpValue: 75,
    wins: 439,
    losses: 381,
    record: '439승 381패 · 승률 54%',
    best: '최고 챌린저',
    opgg: 'https://u.gg/lol/profile/kr/%EC%A3%BD%EA%B0%81%EB%94%9C-kr02/overview',
    profile: 'https://ko.lol/ko/pros/delight/',
    statsLabel: 'u.gg ↗',
    heroLink: { label: '선수 프로필', url: 'https://ko.lol/ko/pros/delight/' },
    streams: [
      { platform: 'soop', url: 'https://ch.sooplive.co.kr/nieh14', handle: '그냥여행가자' },
      { platform: 'chzzk', url: 'https://chzzk.naver.com/59dd654778e3d0b64f3ed06baece805d', handle: 'HLE Delight' }
    ],
    highlights: [
      { id: 'COviyhL_fxc', len: '8:52', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs DK · 2세트', en: 'HLE vs DK · Game 2', ja: 'HLE vs DK 第2試合', zh: 'HLE vs DK · 第2局', tw: 'HLE vs DK · 第2局', 'vi': 'HLE vs DK · Ván 2', es: 'HLE vs DK · Juego 2', pt: 'HLE vs DK · Jogo 2', th: 'HLE vs DK · เกมที่ 2', id: 'HLE vs DK · Game 2' }, event: { ko: '2026 LCK · LCK 300승', en: '2026 LCK · 300th LCK win', ja: '2026 LCK · LCK通算300勝', zh: '2026 LCK · LCK 300胜', tw: '2026 LCK · LCK 300勝', 'vi': 'LCK 2026 · 300 trận thắng LCK', es: 'LCK 2026 · 300ª victoria en la LCK', pt: 'LCK 2026 · 300ª vitória na LCK', th: 'LCK 2026 · ชนะที่ 300 ใน LCK', id: 'LCK 2026 · Kemenangan ke-300 di LCK' }, tags: ['lck', 'sup', 'win300'] , cat: 'highlight', point: { ko: 'LCK 300승 달성', en: 'Reaching 300 LCK wins', ja: 'LCK通算300勝達成', zh: '达成 LCK 300 胜', tw: '達成 LCK 300 勝', vi: 'Cán mốc 300 trận thắng LCK', es: '300 victorias en la LCK', pt: '300 vitórias na LCK', th: 'ครบ 300 ชนะใน LCK', id: '300 kemenangan di LCK' } },

      { id: 'OT-19WY8HFI', len: '12:03', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs T1 · 1세트', en: 'HLE vs T1 · Game 1', ja: 'HLE vs T1 第1試合', zh: 'HLE vs T1 · 第1局', tw: 'HLE vs T1 · 第1局', 'vi': 'HLE vs T1 · Ván 1', es: 'HLE vs T1 · Juego 1', pt: 'HLE vs T1 · Jogo 1', th: 'HLE vs T1 · เกมที่ 1', id: 'HLE vs T1 · Game 1' }, event: { ko: '2026 우리은행 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026 (Woori Bank)', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: ['playoffs', 'lck', 'sup'] , cat: 'highlight', point: { ko: '“기초적인 임플란트다”', en: '“A basic implant”', ja: '「基礎的なインプラントだ」', zh: '“基础的种植牙”', tw: '“基礎的種植牙”', vi: '“Cấy implant cơ bản thôi”', es: '«Un implante básico»', pt: '«Um implante básico»', th: '«รากฟันเทียมพื้นฐาน»', id: '«Implan gigi dasar»' } },

      { id: 'c3QdrFHgxTU', len: '35:59', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'DK vs HLE · 매치', en: 'DK vs HLE · Match', ja: 'DK vs HLE · マッチ', zh: 'DK vs HLE · 比赛', tw: 'DK vs HLE · 比賽', 'vi': 'DK vs HLE · Trận đấu', es: 'DK vs HLE · Partido', pt: 'DK vs HLE · Partida', th: 'DK vs HLE · แมตช์', id: 'DK vs HLE · Laga' }, event: { ko: '2026 LCK 매치 123', en: '2026 LCK · Match 123', ja: '2026 LCK マッチ123', zh: '2026 LCK 第123场', tw: '2026 LCK 第123場', 'vi': 'LCK 2026 · Trận 123', es: 'LCK 2026 · Partido 123', pt: 'LCK 2026 · Partida 123', th: 'LCK 2026 · แมตช์ 123', id: 'LCK 2026 · Laga 123' }, tags: ['lck', 'sup'] , cat: 'highlight', point: { ko: 'DK vs HLE 매치 123', en: 'DK vs HLE, match 123', ja: 'DK vs HLE マッチ123', zh: 'DK vs HLE 第123场', tw: 'DK vs HLE 第123場', vi: 'DK vs HLE, trận 123', es: 'DK vs HLE, partido 123', pt: 'DK vs HLE, partida 123', th: 'DK vs HLE แมตช์ 123', id: 'DK vs HLE, laga 123' } },

      { id: '2FDj-lJth1E', len: '0:20', channel: 'LoL Esports', team: 'HLE', year: 2026, match: { ko: '딜라이트 · 로봇 서폿', en: 'Delight · robot support', ja: 'Delight · ロボットサポート', zh: 'Delight · 机器人辅助', tw: 'Delight · 機器人輔助', 'vi': 'Delight · hỗ trợ robot', es: 'Delight · soporte robot', pt: 'Delight · suporte robô', th: 'Delight · ซัพพอร์ตหุ่นยนต์', id: 'Delight · support robot' }, event: { ko: 'MSI 2026', en: 'MSI 2026', ja: 'MSI 2026', zh: 'MSI 2026', tw: 'MSI 2026', 'vi': 'MSI 2026', es: 'MSI 2026', pt: 'MSI 2026', th: 'MSI 2026', id: 'MSI 2026' }, tags: ['msi', 'champion', 'sup'] , cat: 'shorts', point: { ko: '로봇 서폿 출동', en: 'Robot support on duty', ja: 'ロボットサポート出動', zh: '机器人辅助出动', tw: '機器人輔助出動', vi: 'Hỗ trợ robot xuất trận', es: 'Soporte robot en acción', pt: 'Suporte robô em ação', th: 'ซัพพอร์ตหุ่นยนต์ออกรบ', id: 'Support robot bertugas' } },

      { id: 'PcrXCZYo_58', len: '9:37', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'G2 vs HLE · 1세트', en: 'G2 vs HLE · Game 1', ja: 'G2 vs HLE 第1試合', zh: 'G2 vs HLE · 第1局', tw: 'G2 vs HLE · 第1局', 'vi': 'G2 vs HLE · Ván 1', es: 'G2 vs HLE · Juego 1', pt: 'G2 vs HLE · Jogo 1', th: 'G2 vs HLE · เกมที่ 1', id: 'G2 vs HLE · Game 1' }, event: { ko: '2026 월드 챔피언십 · 스위스', en: 'Worlds 2026 · Swiss', ja: 'ワールズ2026 · スイス', zh: '2026 世界赛 · 瑞士轮', tw: '2026 世界大賽 · 瑞士輪', 'vi': 'Worlds 2026 · Thụy Sĩ', es: 'Mundial 2026 · Suizo', pt: 'Worlds 2026 · Suíço', th: 'Worlds 2026 · สวิส', id: 'Worlds 2026 · Swiss' }, tags: ['worlds', 'sup'] , cat: 'highlight', point: { ko: '이거 제 이모지양', en: 'That one is my emoji sheep', ja: 'これは私の絵文字羊', zh: '这是我的表情羊', tw: '這是我的表情羊', vi: 'Con cừu emoji của tôi', es: 'Esa es mi oveja emoji', pt: 'Aquela é a minha ovelha emoji', th: 'นั่นแกะอีโมจิของฉัน', id: 'Itu domba emoji milikku' } },

      { id: 'oH96rywp2L0', len: '43:39', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs KT · 매치', en: 'HLE vs KT · Match', ja: 'HLE vs KT · マッチ', zh: 'HLE vs KT · 比赛', tw: 'HLE vs KT · 比賽', 'vi': 'HLE vs KT · Trận đấu', es: 'HLE vs KT · Partido', pt: 'HLE vs KT · Partida', th: 'HLE vs KT · แมตช์', id: 'HLE vs KT · Laga' }, event: { ko: '2026 LCK 매치 117', en: '2026 LCK · Match 117', ja: '2026 LCK マッチ117', zh: '2026 LCK 第117场', tw: '2026 LCK 第117場', 'vi': 'LCK 2026 · Trận 117', es: 'LCK 2026 · Partido 117', pt: 'LCK 2026 · Partida 117', th: 'LCK 2026 · แมตช์ 117', id: 'LCK 2026 · Laga 117' }, tags: ['lck', 'sup'] , cat: 'highlight', point: { ko: 'HLE vs KT 매치 117', en: 'HLE vs KT, match 117', ja: 'HLE vs KT マッチ117', zh: 'HLE vs KT 第117场', tw: 'HLE vs KT 第117場', vi: 'HLE vs KT, trận 117', es: 'HLE vs KT, partido 117', pt: 'HLE vs KT, partida 117', th: 'HLE vs KT แมตช์ 117', id: 'HLE vs KT, laga 117' } },
      { id: 'eqj8YKM-PaE', len: '12:46', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs DK · 3세트', en: 'HLE vs DK · Game 3', ja: 'HLE vs DK 第3試合', zh: 'HLE vs DK · 第3局', tw: 'HLE vs DK · 第3局', 'vi': 'HLE vs DK · Ván 3', es: 'HLE vs DK · Juego 3', pt: 'HLE vs DK · Jogo 3', th: 'HLE vs DK · เกมที่ 3', id: 'HLE vs DK · Game 3' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'highlight', player: 'delight', point: { ko: '현시점 지구 1등', en: 'Best in the world right now', ja: '現時点で地球一', zh: '当下地球第一', tw: '當下地球第一', 'vi': 'Số một thế giới hiện tại', es: 'El mejor del mundo ahora mismo', pt: 'O melhor do mundo agora', th: 'ตอนนี้ที่หนึ่งของโลก', id: 'Terbaik di dunia saat ini' } },
      { id: 'UEGOFxU0-zk', len: '35:09', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'BLG vs HLE · 스위스 Day8', en: 'BLG vs HLE · Swiss Day 8', ja: 'BLG vs HLE スイス Day8', zh: 'BLG vs HLE · 瑞士轮 Day8', tw: 'BLG vs HLE · 瑞士輪 Day8', 'vi': 'BLG vs HLE · Thụy Sĩ ngày 8', es: 'BLG vs HLE · Día 8 suizo', pt: 'BLG vs HLE · Dia 8 suíço', th: 'BLG vs HLE · สวิสวันที่ 8', id: 'BLG vs HLE · Hari 8 Swiss' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', player: 'delight', point: { ko: '스위스 마지막 날, BLG전', en: 'The last Swiss day against BLG', ja: 'スイス最終日、BLG戦', zh: '瑞士轮最后一天，对阵 BLG', tw: '瑞士輪最後一天，對陣 BLG', 'vi': 'Ngày cuối Thụy Sĩ, gặp BLG', es: 'El último día suizo contra BLG', pt: 'O último dia suíço contra a BLG', th: 'วันสุดท้ายของสวิสกับ BLG', id: 'Hari terakhir Swiss melawan BLG' } },
      { id: 'tnkIch-yIzc', len: '31:51', channel: 'LCK', team: 'HLE', year: 2026, match: { ko: 'HLE vs DK · 매치 65', en: 'HLE vs DK · Match 65', ja: 'HLE vs DK マッチ65', zh: 'HLE vs DK · 第65场', tw: 'HLE vs DK · 第65場', 'vi': 'HLE vs DK · Trận 65', es: 'HLE vs DK · Partido 65', pt: 'HLE vs DK · Partida 65', th: 'HLE vs DK · แมตช์ 65', id: 'HLE vs DK · Laga 65' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'highlight', player: 'delight', point: { ko: 'HLE vs DK, 매치 65', en: 'HLE vs DK, match 65', ja: 'HLE vs DK マッチ65', zh: 'HLE vs DK，第65场', tw: 'HLE vs DK，第65場', 'vi': 'HLE vs DK, trận 65', es: 'HLE vs DK, partido 65', pt: 'HLE vs DK, partida 65', th: 'HLE vs DK แมตช์ 65', id: 'HLE vs DK, laga 65' } },
      { id: 'M46pXsWIOUc', len: '8:03', channel: 'Hanwha Life Esports', team: 'HLE', year: 2026, match: { ko: '2026 월즈 승리 비하인드 vs TES', en: 'Worlds 2026 win behind vs TES', ja: '2026 ワールズ勝利の舞台裏 vs TES', zh: '2026 世界赛胜利花絮 vs TES', tw: '2026 世界大賽勝利花絮 vs TES', 'vi': 'Hậu trường chiến thắng Worlds 2026 vs TES', es: 'Detrás de la victoria en el Mundial 2026 vs TES', pt: 'Por trás da vitória no Worlds 2026 vs TES', th: 'เบื้องหลังชัยชนะ Worlds 2026 พบ TES', id: 'Di balik kemenangan Worlds 2026 vs TES' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'behind', player: 'delight', point: { ko: '행운의 여신이 내게 미소를 — TES전', en: 'Fortune smiles on us — vs TES', ja: '幸運の女神が微笑む — TES戦', zh: '幸运女神微笑 — 对阵 TES', tw: '幸運女神微笑 — 對陣 TES', 'vi': 'Nữ thần may mắn mỉm cười — gặp TES', es: 'La fortuna nos sonríe — vs TES', pt: 'A sorte sorri para nós — vs TES', th: 'โชคเข้าข้างเรา — พบ TES', id: 'Keberuntungan berpihak — vs TES' } },
    ],
    note: {
      ko: '닉네임이 플레이리스트겨울#KR1 에서 죽각딜#KR02 로 바뀌어 u.gg 새 주소로 연결했어요.',
      en: 'The account name changed from 플레이리스트겨울#KR1 to 죽각딜#KR02, so the stats link opens the new u.gg profile.',
      ja: 'アカウント名が 플레이리스트겨울#KR1 から 죽각딜#KR02 に変わったため、u.ggの新しいプロフィールにリンクしています。',
      zh: '账号名已从 플레이리스트겨울#KR1 改为 죽각딜#KR02，因此战绩链接指向新的 u.gg 个人页。', tw: '帳號名已從 플레이리스트겨울#KR1 改為 죽각딜#KR02，因此戰績連結指向新的 u.gg 個人頁。', 'vi': 'Tên tài khoản đổi từ 플레이리스트겨울#KR1 sang 죽각딜#KR02, nên liên kết thống kê mở hồ sơ u.gg mới.', es: 'El nombre de la cuenta cambió de 플레이리스트겨울#KR1 a 죽각딜#KR02, así que el enlace de estadísticas abre el nuevo perfil de u.gg.', pt: 'O nome da conta mudou de 플레이리스트겨울#KR1 para 죽각딜#KR02, então o link de estatísticas abre o novo perfil no u.gg.', th: 'ชื่อบัญชีเปลี่ยนจาก 플레이리스트겨울#KR1 เป็น 죽각딜#KR02 ลิงก์สถิติจึงเปิดโปรไฟล์ u.gg ใหม่', id: 'Nama akun berubah dari 플레이리스트겨울#KR1 menjadi 죽각딜#KR02, jadi tautan statistik membuka profil u.gg yang baru.' },
    official: {
      stage: { ko: 'Worlds 2026 · 5라운드', en: 'Worlds 2026 · Round 5', ja: 'Worlds 2026 · 第5ラウンド', zh: 'Worlds 2026 · 第5轮', tw: 'Worlds 2026 · 第5輪', 'vi': 'Worlds 2026 · Vòng 5', es: 'Mundial 2026 · Ronda 5', pt: 'Worlds 2026 · Rodada 5', th: 'Worlds 2026 · รอบ 5', id: 'Worlds 2026 · Ronde 5' },
      team: 'HLE', opp: 'BLG', score: '0 : 2', win: false, date: { ko: '11. 01.', en: 'Nov 1', ja: '11月1日', zh: '11月1日', tw: '11月1日', 'vi': '01/11', es: '1 nov', pt: '1 nov', th: '1 พ.ย.', id: '1 Nov' }
    },
    matches: [
      { d: '10. 17.', t: '22:36', champ: '룰루', role: '서폿', win: true, kda: '2/0/12', dur: '15:41' },
      { d: '10. 17.', t: '22:02', champ: '탐 켄치', role: '서폿', win: true, kda: '2/2/25', dur: '26:18' },
      { d: '10. 17.', t: '21:21', champ: '라칸', role: '서폿', win: false, kda: '2/9/14', dur: '29:03' },
      { d: '10. 17.', t: '20:44', champ: '알리스타', role: '서폿', win: true, kda: '3/3/10', dur: '15:12' },
      { d: '10. 16.', t: '23:51', champ: '카밀', role: '서폿', win: true, kda: '5/6/17', dur: '31:22' },
      { d: '10. 16.', t: '23:02', champ: '카르마', role: '서폿', win: true, kda: '4/3/15', dur: '26:07' },
      { d: '10. 16.', t: '22:18', champ: '사일러스', role: '서폿', win: false, kda: '4/7/8', dur: '20:55' },
      { d: '10. 16.', t: '21:44', champ: '카밀', role: '서폿', win: true, kda: '12/0/8', dur: '16:33', perfect: true },
      { d: '10. 16.', t: '21:12', champ: '라칸', role: '서폿', win: false, kda: '1/4/2', dur: '15:04' },
      { d: '10. 15.', t: '23:58', champ: '탐 켄치', role: '서폿', win: true, kda: '0/5/18', dur: '26:41' },
      { d: '10. 15.', t: '23:11', champ: '카밀', role: '서폿', win: true, kda: '6/2/8', dur: '15:20' },
      { d: '10. 15.', t: '22:33', champ: '탐 켄치', role: '서폿', win: true, kda: '3/5/21', dur: '24:15' },
      { d: '10. 15.', t: '21:49', champ: '사일러스', role: '서폿', win: true, kda: '4/11/25', dur: '31:09' },
      { d: '10. 15.', t: '21:02', champ: '자르반 4세', role: '서폿', win: false, kda: '1/3/6', dur: '35:27' },
      { d: '10. 14.', t: '23:26', champ: '뽀삐', role: '서폿', win: false, kda: '2/9/9', dur: '27:14' }
    ],
    records: [
      { event: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, result: 'R5', set: { w: 3, l: 4 }, key: true },
      { event: { ko: 'MSI 2026', en: 'MSI 2026', ja: 'MSI 2026', zh: 'MSI 2026', tw: 'MSI 2026', 'vi': 'MSI 2026', es: 'MSI 2026', pt: 'MSI 2026', th: 'MSI 2026', id: 'MSI 2026' }, result: 'CHAMP', set: { w: 13, l: 7 } },
      { event: { ko: 'LCK 2026 Playoffs', en: 'LCK 2026 Playoffs', ja: 'LCK 2026 プレーオフ', zh: 'LCK 2026 季后赛', tw: 'LCK 2026 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, result: 'RUNNER', set: { w: 8, l: 9 } },
      { event: { ko: 'LCK 2026 정규 1-2라운드', en: 'LCK 2026 Rounds 1–2', ja: 'LCK 2026 レギュラー 1-2', zh: 'LCK 2026 常规赛 第1-2轮', tw: 'LCK 2026 例行賽 第1-2輪', 'vi': 'LCK 2026 vòng 1-2', es: 'LCK 2026 rondas 1-2', pt: 'LCK 2026 rodadas 1-2', th: 'LCK 2026 รอบ 1-2', id: 'LCK 2026 Ronde 1-2' }, result: '', set: { w: 30, l: 10 } },
      { event: { ko: 'KeSPA Cup 2026', en: 'KeSPA Cup 2026', ja: 'KeSPAカップ 2026', zh: '2026 KeSPA 杯', tw: '2026 KeSPA 盃', 'vi': 'KeSPA Cup 2026', es: 'KeSPA Cup 2026', pt: 'KeSPA Cup 2026', th: 'KeSPA Cup 2026', id: 'KeSPA Cup 2026' }, result: '', set: { w: 5, l: 3 } },
      { event: { ko: 'LCK Cup 2026', en: 'LCK Cup 2026', ja: 'LCKカップ 2026', zh: '2026 LCK 杯', tw: '2026 LCK 盃', 'vi': 'LCK Cup 2026', es: 'LCK Cup 2026', pt: 'LCK Cup 2026', th: 'LCK Cup 2026', id: 'LCK Cup 2026' }, result: '', set: { w: 5, l: 9 } }
    ],
    worlds: { stageKey: 'R5', line: { ko: 'BLG에 0:2 패배', en: 'Lost 0–2 to BLG', ja: 'BLGに0-2で敗退', zh: '0:2 负于 BLG', tw: '0:2 負於 BLG', 'vi': 'Thua BLG 0-2', es: 'Derrota 0–2 ante BLG', pt: 'Derrota por 0–2 para a BLG', th: 'แพ้ BLG 0-2', id: 'Kalah 0–2 dari BLG'}, date: { ko: '2026. 11. 01', en: 'Nov 1, 2026', ja: '2026年11月1日', zh: '2026年11月1日', tw: '2026年11月1日', 'vi': '01/11/2026', es: '1 nov 2026', pt: '1 nov 2026', th: '1 พ.ย. 2026', id: '1 Nov 2026' } }
  }
];

const DK_PATH = [
  { round: { ko: '1라운드', en: 'Round 1', ja: '第1ラウンド', zh: '第1轮', tw: '第1輪', 'vi': 'Vòng 1', es: 'Ronda 1', pt: 'Rodada 1', th: 'รอบ 1', id: 'Ronde 1' }, opp: 'G2', score: '1 : 0', win: true, date: { ko: '10. 24.', en: 'Oct 24', ja: '10月24日', zh: '10月24日', tw: '10月24日', 'vi': '24/10', es: '24 oct', pt: '24 out', th: '24 ต.ค.', id: '24 Okt' } },
  { round: { ko: '2라운드', en: 'Round 2', ja: '第2ラウンド', zh: '第2轮', tw: '第2輪', 'vi': 'Vòng 2', es: 'Ronda 2', pt: 'Rodada 2', th: 'รอบ 2', id: 'Ronde 2' }, opp: 'T1', score: '1 : 0', win: true, date: { ko: '10. 25.', en: 'Oct 25', ja: '10月25日', zh: '10月25日', tw: '10月25日', 'vi': '25/10', es: '25 oct', pt: '25 out', th: '25 ต.ค.', id: '25 Okt' } },
  { round: { ko: '3라운드', en: 'Round 3', ja: '第3ラウンド', zh: '第3轮', tw: '第3輪', 'vi': 'Vòng 3', es: 'Ronda 3', pt: 'Rodada 3', th: 'รอบ 3', id: 'Ronde 3' }, opp: 'MKOI', score: '2 : 0', win: true, date: { ko: '10. 26.', en: 'Oct 26', ja: '10月26日', zh: '10月26日', tw: '10月26日', 'vi': '26/10', es: '26 oct', pt: '26 out', th: '26 ต.ค.', id: '26 Okt' } },
  { round: { ko: '8강', en: 'Quarterfinals', ja: 'ベスト8', zh: '八强', tw: '八強', 'vi': 'Tứ kết', es: 'Cuartos de final', pt: 'Quartas de final', th: 'รอบ 8 ทีม', id: 'Perempat final' }, opp: 'BLG', score: '0 : 3', win: false, date: { ko: '11. 06.', en: 'Nov 6', ja: '11月6日', zh: '11月6日', tw: '11月6日', 'vi': '06/11', es: '6 nov', pt: '6 nov', th: '6 พ.ย.', id: '6 Nov' } }
];

const ROSTER_NOTES = {
  doran: 'T1 → DK',
  kanavi: 'HLE → DK',
  showmaker: 'DK',
  smash: 'DK',
  delight: 'HLE → DK'
};

/* 2027 시즌 구조
 * LCK는 2025년부터 스프링·서머 스플릿을 폐지하고 'LCK 컵 → 단일 정규 시즌'으로 진행합니다.
 * 2027 국제 대회 개최지는 LoL e스포츠 2026-11-13 발표(First Stand: All In 중국,
 * MSI 스페인 발렌시아, 월즈 일본 나고야·한국 수원/서울) 기준이며 세부 일정은 추후 공지입니다.
 */
const SEASON_2027 = [
  {
    no: '01',
    name: { ko: 'LCK 컵', en: 'LCK Cup', ja: 'LCKカップ', zh: 'LCK 杯', tw: 'LCK 盃', 'vi': 'LCK Cup', es: 'LCK Cup', pt: 'LCK Cup', th: 'LCK Cup', id: 'LCK Cup' },
    host: { ko: '국내', en: 'Korea', ja: '韓国', zh: '国内', tw: '國內', 'vi': 'Hàn Quốc', es: 'Corea', pt: 'Coreia', th: 'เกาหลี', id: 'Korea' },
    note: { ko: '2027 시즌 개막 · 세부 일정 추후 공지', en: '2027 season opener · schedule to be announced', ja: '2027シーズン開幕 · 詳細日程は追って発表', zh: '2027 赛季开幕 · 详细赛程后续公布', tw: '2027 賽季開幕 · 詳細賽程後續公佈', 'vi': 'Khai mạc mùa 2027 · lịch chi tiết sẽ công bố sau', es: 'Apertura de la temporada 2027 · calendario por anunciar', pt: 'Abertura da temporada 2027 · calendário a anunciar', th: 'เปิดฤดูกาล 2027 · ประกาศตารางภายหลัง', id: 'Pembuka musim 2027 · jadwal menyusul' }
  },
  {
    no: '02',
    name: { ko: 'First Stand: All In', en: 'First Stand: All In', ja: 'First Stand: All In', zh: 'First Stand: All In', tw: 'First Stand: All In', 'vi': 'First Stand: All In', es: 'First Stand: All In', pt: 'First Stand: All In', th: 'First Stand: All In', id: 'First Stand: All In' },
    host: { ko: '중국', en: 'China', ja: '中国', zh: '中国', tw: '中國', 'vi': 'Trung Quốc', es: 'China', pt: 'China', th: 'จีน', id: 'Tiongkok' },
    note: { ko: '2027 한정 확대판 · 형식과 일정은 2027년 1월 발표', en: '2027-only expanded edition · format and dates announced January 2027', ja: '2027年限定の拡大版 · 形式と日程は2027年1月発表', zh: '2027 限定扩大版 · 赛制与赛程于 2027年1月公布', tw: '2027 限定擴大版 · 賽制與賽程於 2027年1月公佈', 'vi': 'Bản mở rộng chỉ trong 2027 · thể thức và lịch công bố tháng 1/2027', es: 'Edición ampliada solo en 2027 · formato y fechas en enero de 2027', pt: 'Edição ampliada só em 2027 · formato e datas em janeiro de 2027', th: 'ฉบับขยายเฉพาะปี 2027 · รูปแบบและวันที่ประกาศมกราคม 2027', id: 'Edisi diperluas khusus 2027 · format dan tanggal diumumkan Januari 2027' }
  },
  {
    no: '03',
    name: { ko: 'LCK 정규 시즌', en: 'LCK regular season', ja: 'LCKレギュラーシーズン', zh: 'LCK 常规赛', tw: 'LCK 例行賽', 'vi': 'Mùa thường LCK', es: 'Temporada regular de la LCK', pt: 'Temporada regular da LCK', th: 'LCK ฤดูกาลปกติ', id: 'Musim reguler LCK' },
    host: { ko: '국내', en: 'Korea', ja: '韓国', zh: '国内', tw: '國內', 'vi': 'Hàn Quốc', es: 'Corea', pt: 'Coreia', th: 'เกาหลี', id: 'Korea' },
    note: { ko: '단일 정규 시즌 · 스프링·서머 스플릿 없음', en: 'One regular season · no spring/summer splits', ja: '単一レギュラーシーズン · スプリング／サマーなし', zh: '单一常规赛 · 无春季/夏季赛', tw: '單一例行賽 · 無春季/夏季賽', 'vi': 'Một mùa thường · không chia Xuân/Hè', es: 'Una temporada regular · sin splits de primavera/verano', pt: 'Uma temporada regular · sem split de primavera/verão', th: 'ฤดูกาลปกติเดียว · ไม่แบ่งสปริง/ซัมเมอร์', id: 'Satu musim reguler · tanpa split spring/summer' }
  },
  {
    no: '04',
    name: { ko: 'MSI 2027', en: 'MSI 2027', ja: 'MSI 2027', zh: 'MSI 2027', tw: 'MSI 2027', 'vi': 'MSI 2027', es: 'MSI 2027', pt: 'MSI 2027', th: 'MSI 2027', id: 'MSI 2027' },
    host: { ko: '발렌시아', en: 'Valencia', ja: 'バレンシア', zh: '巴伦西亚', tw: '巴倫西亞', 'vi': 'Valencia', es: 'Valencia', pt: 'Valência', th: 'บาเลนเซีย', id: 'Valencia' },
    note: { ko: '미드 시즌 인비테이셔널 · 스페인 발렌시아', en: 'Mid-Season Invitational · Valencia, Spain', ja: 'ミッドシーズン・インビテーショナル · スペイン・バレンシア', zh: '季中冠军赛 · 西班牙 巴伦西亚', tw: '季中冠軍賽 · 西班牙 巴倫西亞', 'vi': 'Mid-Season Invitational · Valencia, Tây Ban Nha', es: 'Mid-Season Invitational · Valencia, España', pt: 'Mid-Season Invitational · Valência, Espanha', th: 'Mid-Season Invitational · บาเลนเซีย สเปน', id: 'Mid-Season Invitational · Valencia, Spanyol' }
  },
  {
    no: '05',
    name: { ko: '월즈 2027', en: 'Worlds 2027', ja: 'Worlds 2027', zh: '2027 全球总决赛', tw: '2027 全球總決賽', 'vi': 'Worlds 2027', es: 'Mundial 2027', pt: 'Worlds 2027', th: 'Worlds 2027', id: 'Worlds 2027' },
    host: { ko: '일본 · 한국', en: 'Japan · Korea', ja: '日本・韓国', zh: '日本 · 韩国', tw: '日本 · 韓國', 'vi': 'Nhật Bản · Hàn Quốc', es: 'Japón · Corea', pt: 'Japão · Coreia', th: 'ญี่ปุ่น · เกาหลี', id: 'Jepang · Korea' },
    note: { ko: '스위스 나고야 · 8강/4강 수원 · 결승 서울', en: 'Swiss in Nagoya · quarters/semis in Suwon · final in Seoul', ja: 'スイスは名古屋 · 準々決勝／準決勝は水原 · 決勝はソウル', zh: '瑞士轮 名古屋 · 八强/四强 水原 · 决赛 首尔', tw: '瑞士輪 名古屋 · 八強/四強 水原 · 決賽 首爾', 'vi': 'Thụy Sĩ ở Nagoya · tứ kết/bán kết ở Suwon · chung kết ở Seoul', es: 'Suizo en Nagoya · cuartos y semis en Suwon · final en Seúl', pt: 'Suíço em Nagoya · quartas e semis em Suwon · final em Seul', th: 'สวิสที่นาโกย่า · 8 ทีม/รองฯ ที่ซูวอน · ชิงที่โซล', id: 'Swiss di Nagoya · perempat/semi di Suwon · final di Seoul' }
  }
];

/* 챔피언 이름 (Riot Data Dragon 16.23.1 · ko_KR · en_US · ja_JP · zh_CN · zh_TW · vi_VN · es_ES · pt_BR · th_TH · id_ID)
 * data.js 는 한국어 이름을 쓰고, Riot API 는 영어 이름을 주기 때문에 10개 언어를 한 표에 둡니다.
 * 칸 순서: ko · en · ja · zh · tw · vi · es · pt · th · id (app.js CHAMP_COL 과 같아야 함).
 * tools/make_champions.py 로 다시 만들 수 있습니다. */
const CHAMPIONS = {
  'Aatrox': ['아트록스', 'Aatrox', 'エイトロックス', '暗裔剑魔', '厄薩斯', 'Aatrox', 'Aatrox', 'Aatrox', 'Aatrox', 'Aatrox'],
  'Ahri': ['아리', 'Ahri', 'アーリ', '九尾妖狐', '阿璃', 'Ahri', 'Ahri', 'Ahri', 'Ahri', 'Ahri'],
  'Akali': ['아칼리', 'Akali', 'アカリ', '离群之刺', '阿卡莉', 'Akali', 'Akali', 'Akali', 'Akali', 'Akali'],
  'Akshan': ['아크샨', 'Akshan', 'アクシャン', '影哨', '埃可尚', 'Akshan', 'Akshan', 'Akshan', 'Akshan', 'Akshan'],
  'Alistar': ['알리스타', 'Alistar', 'アリスター', '牛头酋长', '亞歷斯塔', 'Alistar', 'Alistar', 'Alistar', 'Alistar', 'Alistar'],
  'Ambessa': ['암베사', 'Ambessa', 'アンベッサ', '铁血狼母', '安比薩', 'Ambessa', 'Ambessa', 'Ambessa', 'Ambessa', 'Ambessa'],
  'Amumu': ['아무무', 'Amumu', 'アムム', '殇之木乃伊', '阿姆姆', 'Amumu', 'Amumu', 'Amumu', 'Amumu', 'Amumu'],
  'Anivia': ['애니비아', 'Anivia', 'アニビア', '冰晶凤凰', '艾妮維亞', 'Anivia', 'Anivia', 'Anivia', 'Anivia', 'Anivia'],
  'Annie': ['애니', 'Annie', 'アニー', '黑暗之女', '安妮', 'Annie', 'Annie', 'Annie', 'Annie', 'Annie'],
  'Aphelios': ['아펠리오스', 'Aphelios', 'アフェリオス', '残月之肃', '亞菲利歐', 'Aphelios', 'Aphelios', 'Aphelios', 'Aphelios', 'Aphelios'],
  'Ashe': ['애쉬', 'Ashe', 'アッシュ', '寒冰射手', '艾希', 'Ashe', 'Ashe', 'Ashe', 'Ashe', 'Ashe'],
  'AurelionSol': ['아우렐리온 솔', 'Aurelion Sol', 'オレリオン・ソル', '铸星龙王', '翱銳龍獸', 'Aurelion Sol', 'Aurelion Sol', 'Aurelion Sol', 'Aurelion Sol', 'Aurelion Sol'],
  'Aurora': ['오로라', 'Aurora', 'オーロラ', '双界灵兔', '歐羅拉', 'Aurora', 'Aurora', 'Aurora', 'Aurora', 'Aurora'],
  'Azir': ['아지르', 'Azir', 'アジール', '沙漠皇帝', '阿祈爾', 'Azir', 'Azir', 'Azir', 'Azir', 'Azir'],
  'Bard': ['바드', 'Bard', 'バード', '星界游神', '巴德', 'Bard', 'Bardo', 'Bardo', 'Bard', 'Bard'],
  'Belveth': ['벨베스', 'Bel\'Veth', 'ベル＝ヴェス', '虚空女皇', '貝爾薇斯', 'Bel\'Veth', 'Bel\'Veth', 'Bel\'Veth', 'Bel\'Veth', 'Bel\'Veth'],
  'Blitzcrank': ['블리츠크랭크', 'Blitzcrank', 'ブリッツクランク', '蒸汽机器人', '布里茨', 'Blitzcrank', 'Blitzcrank', 'Blitzcrank', 'Blitzcrank', 'Blitzcrank'],
  'Brand': ['브랜드', 'Brand', 'ブランド', '复仇焰魂', '布蘭德', 'Brand', 'Brand', 'Brand', 'Brand', 'Brand'],
  'Braum': ['브라움', 'Braum', 'ブラウム', '弗雷尔卓德之心', '布郎姆', 'Braum', 'Braum', 'Braum', 'Braum', 'Braum'],
  'Briar': ['브라이어', 'Briar', 'ブライアー', '狂厄蔷薇', '布蕾爾', 'Briar', 'Briar', 'Briar', 'Briar', 'Briar'],
  'Caitlyn': ['케이틀린', 'Caitlyn', 'ケイトリン', '皮城女警', '凱特琳', 'Caitlyn', 'Caitlyn', 'Caitlyn', 'Caitlyn', 'Caitlyn'],
  'Camille': ['카밀', 'Camille', 'カミール', '青钢影', '卡蜜兒', 'Camille', 'Camille', 'Camille', 'Camille', 'Camille'],
  'Cassiopeia': ['카시오페아', 'Cassiopeia', 'カシオペア', '魔蛇之拥', '卡莎碧雅', 'Cassiopeia', 'Cassiopeia', 'Cassiopeia', 'Cassiopeia', 'Cassiopeia'],
  'Chogath': ['초가스', 'Cho\'Gath', 'チョ＝ガス', '虚空恐惧', '科加斯', 'Cho\'Gath', 'Cho\'Gath', 'Cho\'Gath', 'Cho\'Gath', 'Cho\'Gath'],
  'Corki': ['코르키', 'Corki', 'コーキ', '英勇投弹手', '庫奇', 'Corki', 'Corki', 'Corki', 'Corki', 'Corki'],
  'Darius': ['다리우스', 'Darius', 'ダリウス', '诺克萨斯之手', '達瑞斯', 'Darius', 'Darius', 'Darius', 'Darius', 'Darius'],
  'Diana': ['다이애나', 'Diana', 'ダイアナ', '皎月女神', '黛安娜', 'Diana', 'Diana', 'Diana', 'Diana', 'Diana'],
  'DrMundo': ['문도 박사', 'Dr. Mundo', 'ドクター・ムンド', '祖安狂人', '蒙多醫生', 'Dr. Mundo', 'Dr. Mundo', 'Dr. Mundo', 'Dr. Mundo', 'Dr. Mundo'],
  'Draven': ['드레이븐', 'Draven', 'ドレイヴン', '荣耀行刑官', '達瑞文', 'Draven', 'Draven', 'Draven', 'Draven', 'Draven'],
  'Ekko': ['에코', 'Ekko', 'エコー', '时间刺客', '艾克', 'Ekko', 'Ekko', 'Ekko', 'Ekko', 'Ekko'],
  'Elise': ['엘리스', 'Elise', 'エリス', '蜘蛛女皇', '伊莉絲', 'Elise', 'Elise', 'Elise', 'Elise', 'Elise'],
  'Evelynn': ['이블린', 'Evelynn', 'イブリン', '痛苦之拥', '伊芙琳', 'Evelynn', 'Evelynn', 'Evelynn', 'Evelynn', 'Evelynn'],
  'Ezreal': ['이즈리얼', 'Ezreal', 'エズリアル', '探险家', '伊澤瑞爾', 'Ezreal', 'Ezreal', 'Ezreal', 'Ezreal', 'Ezreal'],
  'Fiddlesticks': ['피들스틱', 'Fiddlesticks', 'フィドルスティックス', '远古恐惧', '費德提克', 'Fiddlesticks', 'Fiddlesticks', 'Fiddlesticks', 'Fiddlesticks', 'Fiddlesticks'],
  'Fiora': ['피오라', 'Fiora', 'フィオラ', '无双剑姬', '菲歐拉', 'Fiora', 'Fiora', 'Fiora', 'Fiora', 'Fiora'],
  'Fizz': ['피즈', 'Fizz', 'フィズ', '潮汐海灵', '飛斯', 'Fizz', 'Fizz', 'Fizz', 'Fizz', 'Fizz'],
  'Galio': ['갈리오', 'Galio', 'ガリオ', '正义巨像', '加里歐', 'Galio', 'Galio', 'Galio', 'Galio', 'Galio'],
  'Gangplank': ['갱플랭크', 'Gangplank', 'ガングプランク', '海洋之灾', '剛普朗克', 'Gangplank', 'Gangplank', 'Gangplank', 'Gangplank', 'Gangplank'],
  'Garen': ['가렌', 'Garen', 'ガレン', '德玛西亚之力', '蓋倫', 'Garen', 'Garen', 'Garen', 'Garen', 'Garen'],
  'Gnar': ['나르', 'Gnar', 'ナー', '迷失之牙', '吶兒', 'Gnar', 'Gnar', 'Gnar', 'Gnar', 'Gnar'],
  'Gragas': ['그라가스', 'Gragas', 'グラガス', '酒桶', '古拉格斯', 'Gragas', 'Gragas', 'Gragas', 'Gragas', 'Gragas'],
  'Graves': ['그레이브즈', 'Graves', 'グレイブス', '法外狂徒', '葛雷夫', 'Graves', 'Graves', 'Graves', 'Graves', 'Graves'],
  'Gwen': ['그웬', 'Gwen', 'グウェン', '灵罗娃娃', '關', 'Gwen', 'Gwen', 'Gwen', 'Gwen', 'Gwen'],
  'Hecarim': ['헤카림', 'Hecarim', 'ヘカリム', '战争之影', '赫克林', 'Hecarim', 'Hecarim', 'Hecarim', 'Hecarim', 'Hecarim'],
  'Heimerdinger': ['하이머딩거', 'Heimerdinger', 'ハイマーディンガー', '大发明家', '漢默丁格', 'Heimerdinger', 'Heimerdinger', 'Heimerdinger', 'Heimerdinger', 'Heimerdinger'],
  'Hwei': ['흐웨이', 'Hwei', 'フェイ', '异画师', '赫威', 'Hwei', 'Hwei', 'Hwei', 'Hwei', 'Hwei'],
  'Illaoi': ['일라오이', 'Illaoi', 'イラオイ', '海兽祭司', '伊羅旖', 'Illaoi', 'Illaoi', 'Illaoi', 'Illaoi', 'Illaoi'],
  'Irelia': ['이렐리아', 'Irelia', 'イレリア', '刀锋舞者', '伊瑞莉雅', 'Irelia', 'Irelia', 'Irelia', 'Irelia', 'Irelia'],
  'Ivern': ['아이번', 'Ivern', 'アイバーン', '翠神', '埃爾文', 'Ivern', 'Ivern', 'Ivern', 'Ivern', 'Ivern'],
  'Janna': ['잔나', 'Janna', 'ジャンナ', '风暴之怒', '珍娜', 'Janna', 'Janna', 'Janna', 'Janna', 'Janna'],
  'JarvanIV': ['자르반 4세', 'Jarvan IV', 'ジャーヴァンⅣ', '德玛西亚皇子', '嘉文四世', 'Jarvan IV', 'Jarvan IV', 'Jarvan IV', 'Jarvan IV', 'Jarvan IV'],
  'Jax': ['잭스', 'Jax', 'ジャックス', '武器大师', '賈克斯', 'Jax', 'Jax', 'Jax', 'Jax', 'Jax'],
  'Jayce': ['제이스', 'Jayce', 'ジェイス', '未来守护者', '杰西', 'Jayce', 'Jayce', 'Jayce', 'Jayce', 'Jayce'],
  'Jhin': ['진', 'Jhin', 'ジン', '戏命师', '燼', 'Jhin', 'Jhin', 'Jhin', 'Jhin', 'Jhin'],
  'Jinx': ['징크스', 'Jinx', 'ジンクス', '暴走萝莉', '吉茵珂絲', 'Jinx', 'Jinx', 'Jinx', 'Jinx', 'Jinx'],
  'KSante': ['크산테', 'K\'Sante', 'カ・サンテ', '纳祖芒荣耀', '卡桑帝', 'K\'Sante', 'K\'Sante', 'K\'Sante', 'K\'Sante', 'K\'Sante'],
  'Kaisa': ['카이사', 'Kai\'Sa', 'カイ＝サ', '虚空之女', '凱莎', 'Kai\'Sa', 'Kai\'Sa', 'Kai\'Sa', 'Kai\'Sa', 'Kai\'Sa'],
  'Kalista': ['칼리스타', 'Kalista', 'カリスタ', '复仇之矛', '克黎思妲', 'Kalista', 'Kalista', 'Kalista', 'Kalista', 'Kalista'],
  'Karma': ['카르마', 'Karma', 'カルマ', '天启者', '卡瑪', 'Karma', 'Karma', 'Karma', 'Karma', 'Karma'],
  'Karthus': ['카서스', 'Karthus', 'カーサス', '死亡颂唱者', '卡爾瑟斯', 'Karthus', 'Karthus', 'Karthus', 'Karthus', 'Karthus'],
  'Kassadin': ['카사딘', 'Kassadin', 'カサディン', '虚空行者', '卡薩丁', 'Kassadin', 'Kassadin', 'Kassadin', 'Kassadin', 'Kassadin'],
  'Katarina': ['카타리나', 'Katarina', 'カタリナ', '不祥之刃', '卡特蓮娜', 'Katarina', 'Katarina', 'Katarina', 'Katarina', 'Katarina'],
  'Kayle': ['케일', 'Kayle', 'ケイル', '正义天使', '凱爾', 'Kayle', 'Kayle', 'Kayle', 'Kayle', 'Kayle'],
  'Kayn': ['케인', 'Kayn', 'ケイン', '影流之镰', '慨影', 'Kayn', 'Kayn', 'Kayn', 'Kayn', 'Kayn'],
  'Kennen': ['케넨', 'Kennen', 'ケネン', '狂暴之心', '凱能', 'Kennen', 'Kennen', 'Kennen', 'Kennen', 'Kennen'],
  'Khazix': ['카직스', 'Kha\'Zix', 'カ＝ジックス', '虚空掠夺者', '卡力斯', 'Kha\'Zix', 'Kha\'Zix', 'Kha\'Zix', 'Kha\'Zix', 'Kha\'Zix'],
  'Kindred': ['킨드레드', 'Kindred', 'キンドレッド', '永猎双子', '鏡爪', 'Kindred', 'Kindred', 'Kindred', 'Kindred', 'Kindred'],
  'Kled': ['클레드', 'Kled', 'クレッド', '暴怒骑士', '克雷德', 'Kled', 'Kled', 'Kled', 'Kled', 'Kled'],
  'KogMaw': ['코그모', 'Kog\'Maw', 'コグ＝マウ', '深渊巨口', '寇格魔', 'Kog\'Maw', 'Kog\'Maw', 'Kog\'Maw', 'Kog\'Maw', 'Kog\'Maw'],
  'Leblanc': ['르블랑', 'LeBlanc', 'ルブラン', '诡术妖姬', '勒布朗', 'LeBlanc', 'LeBlanc', 'LeBlanc', 'LeBlanc', 'LeBlanc'],
  'LeeSin': ['리 신', 'Lee Sin', 'リー・シン', '盲僧', '李星', 'Lee Sin', 'Lee Sin', 'Lee Sin', 'Lee Sin', 'Lee Sin'],
  'Leona': ['레오나', 'Leona', 'レオナ', '曙光女神', '雷歐娜', 'Leona', 'Leona', 'Leona', 'Leona', 'Leona'],
  'Lillia': ['릴리아', 'Lillia', 'リリア', '含羞蓓蕾', '莉莉亞', 'Lillia', 'Lillia', 'Lillia', 'Lillia', 'Lillia'],
  'Lissandra': ['리산드라', 'Lissandra', 'リサンドラ', '冰霜女巫', '麗珊卓', 'Lissandra', 'Lissandra', 'Lissandra', 'Lissandra', 'Lissandra'],
  'Locke': ['로크', 'Locke', 'ロック', '灰烬驱魔人', '洛克', 'Locke', 'Locke', 'Locke', 'Locke', 'Locke'],
  'Lucian': ['루시안', 'Lucian', 'ルシアン', '圣枪游侠', '路西恩', 'Lucian', 'Lucian', 'Lucian', 'Lucian', 'Lucian'],
  'Lulu': ['룰루', 'Lulu', 'ルル', '仙灵女巫', '露璐', 'Lulu', 'Lulu', 'Lulu', 'Lulu', 'Lulu'],
  'Lux': ['럭스', 'Lux', 'ラックス', '光辉女郎', '拉克絲', 'Lux', 'Lux', 'Lux', 'Lux', 'Lux'],
  'Malphite': ['말파이트', 'Malphite', 'マルファイト', '熔岩巨兽', '墨菲特', 'Malphite', 'Malphite', 'Malphite', 'Malphite', 'Malphite'],
  'Malzahar': ['말자하', 'Malzahar', 'マルザハール', '虚空先知', '馬爾札哈', 'Malzahar', 'Malzahar', 'Malzahar', 'Malzahar', 'Malzahar'],
  'Maokai': ['마오카이', 'Maokai', 'マオカイ', '扭曲树精', '茂凱', 'Maokai', 'Maokai', 'Maokai', 'Maokai', 'Maokai'],
  'MasterYi': ['마스터 이', 'Master Yi', 'マスター・イー', '无极剑圣', '易大師', 'Master Yi', 'Maestro Yi', 'Master Yi', 'Master Yi', 'Master Yi'],
  'Mel': ['멜', 'Mel', 'メル', '流光镜影', '梅爾', 'Mel', 'Mel', 'Mel', 'Mel', 'Mel'],
  'Milio': ['밀리오', 'Milio', 'ミリオ', '明烛', '米里歐', 'Milio', 'Milio', 'Milio', 'Milio', 'Milio'],
  'MissFortune': ['미스 포츈', 'Miss Fortune', 'ミス・フォーチュン', '赏金猎人', '好運姐', 'Miss Fortune', 'Miss Fortune', 'Miss Fortune', 'Miss Fortune', 'Miss Fortune'],
  'MonkeyKing': ['오공', 'Wukong', 'ウーコン', '齐天大圣', '悟空', 'Ngộ Không', 'Wukong', 'Wukong', 'Wukong', 'Wukong'],
  'Mordekaiser': ['모데카이저', 'Mordekaiser', 'モルデカイザー', '铁铠冥魂', '魔鬥凱薩', 'Mordekaiser', 'Mordekaiser', 'Mordekaiser', 'Mordekaiser', 'Mordekaiser'],
  'Morgana': ['모르가나', 'Morgana', 'モルガナ', '堕落天使', '魔甘娜', 'Morgana', 'Morgana', 'Morgana', 'Morgana', 'Morgana'],
  'Naafiri': ['나피리', 'Naafiri', 'ナフィーリ', '百裂冥犬', '娜菲芮', 'Naafiri', 'Naafiri', 'Naafiri', 'Naafiri', 'Naafiri'],
  'Nami': ['나미', 'Nami', 'ナミ', '唤潮鲛姬', '娜米', 'Nami', 'Nami', 'Nami', 'Nami', 'Nami'],
  'Nasus': ['나서스', 'Nasus', 'ナサス', '沙漠死神', '納瑟斯', 'Nasus', 'Nasus', 'Nasus', 'Nasus', 'Nasus'],
  'Nautilus': ['노틸러스', 'Nautilus', 'ノーチラス', '深海泰坦', '納帝魯斯', 'Nautilus', 'Nautilus', 'Nautilus', 'Nautilus', 'Nautilus'],
  'Neeko': ['니코', 'Neeko', 'ニーコ', '万花通灵', '妮可', 'Neeko', 'Neeko', 'Neeko', 'Neeko', 'Neeko'],
  'Nidalee': ['니달리', 'Nidalee', 'ニダリー', '狂野女猎手', '奈德麗', 'Nidalee', 'Nidalee', 'Nidalee', 'Nidalee', 'Nidalee'],
  'Nilah': ['닐라', 'Nilah', 'ニーラ', '不羁之悦', '淣菈', 'Nilah', 'Nilah', 'Nilah', 'Nilah', 'Nilah'],
  'Nocturne': ['녹턴', 'Nocturne', 'ノクターン', '永恒梦魇', '夜曲', 'Nocturne', 'Nocturne', 'Nocturne', 'Nocturne', 'Nocturne'],
  'Nunu': ['누누와 윌럼프', 'Nunu & Willump', 'ヌヌ＆ウィルンプ', '雪原双子', '努努和威朗普', 'Nunu & Willump', 'Nunu y Willump', 'Nunu e Willump', 'Nunu & Willump', 'Nunu & Willump'],
  'Olaf': ['올라프', 'Olaf', 'オラフ', '狂战士', '歐拉夫', 'Olaf', 'Olaf', 'Olaf', 'Olaf', 'Olaf'],
  'Orianna': ['오리아나', 'Orianna', 'オリアナ', '发条魔灵', '奧莉安娜', 'Orianna', 'Orianna', 'Orianna', 'Orianna', 'Orianna'],
  'Ornn': ['오른', 'Ornn', 'オーン', '山隐之焰', '鄂爾', 'Ornn', 'Ornn', 'Ornn', 'Ornn', 'Ornn'],
  'Pantheon': ['판테온', 'Pantheon', 'パンテオン', '不屈之枪', '潘森', 'Pantheon', 'Pantheon', 'Pantheon', 'Pantheon', 'Pantheon'],
  'Poppy': ['뽀삐', 'Poppy', 'ポッピー', '圣锤之毅', '波比', 'Poppy', 'Poppy', 'Poppy', 'Poppy', 'Poppy'],
  'Pyke': ['파이크', 'Pyke', 'パイク', '血港鬼影', '派克', 'Pyke', 'Pyke', 'Pyke', 'Pyke', 'Pyke'],
  'Qiyana': ['키아나', 'Qiyana', 'キヤナ', '元素女皇', '姬亞娜', 'Qiyana', 'Qiyana', 'Qiyana', 'Qiyana', 'Qiyana'],
  'Quinn': ['퀸', 'Quinn', 'クイン', '德玛西亚之翼', '葵恩', 'Quinn', 'Quinn', 'Quinn', 'Quinn', 'Quinn'],
  'Rakan': ['라칸', 'Rakan', 'ラカン', '幻翎', '銳空', 'Rakan', 'Rakan', 'Rakan', 'Rakan', 'Rakan'],
  'Rammus': ['람머스', 'Rammus', 'ラムス', '披甲龙龟', '拉姆斯', 'Rammus', 'Rammus', 'Rammus', 'Rammus', 'Rammus'],
  'RekSai': ['렉사이', 'Rek\'Sai', 'レク＝サイ', '虚空遁地兽', '雷珂煞', 'Rek\'Sai', 'Rek\'Sai', 'Rek\'Sai', 'Rek\'Sai', 'Rek\'Sai'],
  'Rell': ['렐', 'Rell', 'レル', '镕铁少女', '銳兒', 'Rell', 'Rell', 'Rell', 'Rell', 'Rell'],
  'Renata': ['레나타 글라스크', 'Renata Glasc', 'レナータ・グラスク', '炼金男爵', '睿娜妲．格萊斯克', 'Renata Glasc', 'Renata Glasc', 'Renata Glasc', 'Renata Glasc', 'Renata Glasc'],
  'Renekton': ['레넥톤', 'Renekton', 'レネクトン', '荒漠屠夫', '雷尼克頓', 'Renekton', 'Renekton', 'Renekton', 'Renekton', 'Renekton'],
  'Rengar': ['렝가', 'Rengar', 'レンガー', '傲之追猎者', '雷葛爾', 'Rengar', 'Rengar', 'Rengar', 'Rengar', 'Rengar'],
  'Riven': ['리븐', 'Riven', 'リヴェン', '放逐之刃', '雷玟', 'Riven', 'Riven', 'Riven', 'Riven', 'Riven'],
  'Rumble': ['럼블', 'Rumble', 'ランブル', '机械公敌', '藍寶', 'Rumble', 'Rumble', 'Rumble', 'Rumble', 'Rumble'],
  'Ryze': ['라이즈', 'Ryze', 'ライズ', '符文法师', '雷茲', 'Ryze', 'Ryze', 'Ryze', 'Ryze', 'Ryze'],
  'Samira': ['사미라', 'Samira', 'サミーラ', '沙漠玫瑰', '煞蜜拉', 'Samira', 'Samira', 'Samira', 'Samira', 'Samira'],
  'Sejuani': ['세주아니', 'Sejuani', 'セジュアニ', '北地之怒', '史瓦妮', 'Sejuani', 'Sejuani', 'Sejuani', 'Sejuani', 'Sejuani'],
  'Senna': ['세나', 'Senna', 'セナ', '涤魂圣枪', '姍娜', 'Senna', 'Senna', 'Senna', 'Senna', 'Senna'],
  'Seraphine': ['세라핀', 'Seraphine', 'セラフィーン', '星籁歌姬', '瑟菈紛', 'Seraphine', 'Seraphine', 'Seraphine', 'Seraphine', 'Seraphine'],
  'Sett': ['세트', 'Sett', 'セト', '腕豪', '賽特', 'Sett', 'Sett', 'Sett', 'Sett', 'Sett'],
  'Shaco': ['샤코', 'Shaco', 'シャコ', '恶魔小丑', '薩科', 'Shaco', 'Shaco', 'Shaco', 'Shaco', 'Shaco'],
  'Shen': ['쉔', 'Shen', 'シェン', '暮光之眼', '慎', 'Shen', 'Shen', 'Shen', 'Shen', 'Shen'],
  'Shyvana': ['쉬바나', 'Shyvana', 'シヴァーナ', '龙血武姬', '希瓦娜', 'Shyvana', 'Shyvana', 'Shyvana', 'Shyvana', 'Shyvana'],
  'Singed': ['신지드', 'Singed', 'シンジド', '炼金术士', '辛吉德', 'Singed', 'Singed', 'Singed', 'Singed', 'Singed'],
  'Sion': ['사이온', 'Sion', 'サイオン', '亡灵战神', '賽恩', 'Sion', 'Sion', 'Sion', 'Sion', 'Sion'],
  'Sivir': ['시비르', 'Sivir', 'シヴィア', '战争女神', '希維爾', 'Sivir', 'Sivir', 'Sivir', 'Sivir', 'Sivir'],
  'Skarner': ['스카너', 'Skarner', 'スカーナー', '上古领主', '史加納', 'Skarner', 'Skarner', 'Skarner', 'Skarner', 'Skarner'],
  'Smolder': ['스몰더', 'Smolder', 'スモルダー', '炽炎雏龙', '史矛德', 'Smolder', 'Smolder', 'Smolder', 'Smolder', 'Smolder'],
  'Sona': ['소나', 'Sona', 'ソナ', '琴瑟仙女', '索娜', 'Sona', 'Sona', 'Sona', 'Sona', 'Sona'],
  'Soraka': ['소라카', 'Soraka', 'ソラカ', '众星之子', '索拉卡', 'Soraka', 'Soraka', 'Soraka', 'Soraka', 'Soraka'],
  'Swain': ['스웨인', 'Swain', 'スウェイン', '诺克萨斯统领', '斯溫', 'Swain', 'Swain', 'Swain', 'Swain', 'Swain'],
  'Sylas': ['사일러스', 'Sylas', 'サイラス', '解脱者', '賽勒斯', 'Sylas', 'Sylas', 'Sylas', 'Sylas', 'Sylas'],
  'Syndra': ['신드라', 'Syndra', 'シンドラ', '暗黑元首', '星朵拉', 'Syndra', 'Syndra', 'Syndra', 'Syndra', 'Syndra'],
  'TahmKench': ['탐 켄치', 'Tahm Kench', 'タム・ケンチ', '河流之王', '貪啃奇', 'Tahm Kench', 'Tahm Kench', 'Tahm Kench', 'Tahm Kench', 'Tahm Kench'],
  'Taliyah': ['탈리야', 'Taliyah', 'タリヤ', '岩雀', '塔莉雅', 'Taliyah', 'Taliyah', 'Taliyah', 'Taliyah', 'Taliyah'],
  'Talon': ['탈론', 'Talon', 'タロン', '刀锋之影', '塔隆', 'Talon', 'Talon', 'Talon', 'Talon', 'Talon'],
  'Taric': ['타릭', 'Taric', 'タリック', '瓦洛兰之盾', '塔里克', 'Taric', 'Taric', 'Taric', 'Taric', 'Taric'],
  'Teemo': ['티모', 'Teemo', 'ティーモ', '迅捷斥候', '提摩', 'Teemo', 'Teemo', 'Teemo', 'Teemo', 'Teemo'],
  'Thresh': ['쓰레쉬', 'Thresh', 'スレッシュ', '魂锁典狱长', '瑟雷西', 'Thresh', 'Thresh', 'Thresh', 'Thresh', 'Thresh'],
  'Tristana': ['트리스타나', 'Tristana', 'トリスターナ', '麦林炮手', '崔絲塔娜', 'Tristana', 'Tristana', 'Tristana', 'Tristana', 'Tristana'],
  'Trundle': ['트런들', 'Trundle', 'トランドル', '巨魔之王', '特朗德', 'Trundle', 'Trundle', 'Trundle', 'Trundle', 'Trundle'],
  'Tryndamere': ['트린다미어', 'Tryndamere', 'トリンダメア', '蛮族之王', '泰達米爾', 'Tryndamere', 'Tryndamere', 'Tryndamere', 'Tryndamere', 'Tryndamere'],
  'TwistedFate': ['트위스티드 페이트', 'Twisted Fate', 'ツイステッド・フェイト', '卡牌大师', '逆命', 'Twisted Fate', 'Twisted Fate', 'Twisted Fate', 'Twisted Fate', 'Twisted Fate'],
  'Twitch': ['트위치', 'Twitch', 'トゥイッチ', '瘟疫之源', '圖奇', 'Twitch', 'Twitch', 'Twitch', 'Twitch', 'Twitch'],
  'Udyr': ['우디르', 'Udyr', 'ウディア', '兽灵行者', '烏迪爾', 'Udyr', 'Udyr', 'Udyr', 'Udyr', 'Udyr'],
  'Urgot': ['우르곳', 'Urgot', 'アーゴット', '无畏战车', '烏爾加特', 'Urgot', 'Urgot', 'Urgot', 'Urgot', 'Urgot'],
  'Varus': ['바루스', 'Varus', 'ヴァルス', '惩戒之箭', '法洛士', 'Varus', 'Varus', 'Varus', 'Varus', 'Varus'],
  'Vayne': ['베인', 'Vayne', 'ヴェイン', '暗夜猎手', '汎', 'Vayne', 'Vayne', 'Vayne', 'Vayne', 'Vayne'],
  'Veigar': ['베이가', 'Veigar', 'ベイガー', '邪恶小法师', '維迦', 'Veigar', 'Veigar', 'Veigar', 'Veigar', 'Veigar'],
  'Velkoz': ['벨코즈', 'Vel\'Koz', 'ヴェル＝コズ', '虚空之眼', '威寇茲', 'Vel\'Koz', 'Vel\'Koz', 'Vel\'Koz', 'Vel\'Koz', 'Vel\'Koz'],
  'Vex': ['벡스', 'Vex', 'ヴェックス', '愁云使者', '薇可絲', 'Vex', 'Vex', 'Vex', 'Vex', 'Vex'],
  'Vi': ['바이', 'Vi', 'ヴァイ', '皮城执法官', '菲艾', 'Vi', 'Vi', 'Vi', 'Vi', 'Vi'],
  'Viego': ['비에고', 'Viego', 'ヴィエゴ', '破败之王', '維爾戈', 'Viego', 'Viego', 'Viego', 'Viego', 'Viego'],
  'Viktor': ['빅토르', 'Viktor', 'ビクター', '奥术先驱', '維克特', 'Viktor', 'Viktor', 'Viktor', 'Viktor', 'Viktor'],
  'Vladimir': ['블라디미르', 'Vladimir', 'ブラッドミア', '猩红收割者', '弗拉迪米爾', 'Vladimir', 'Vladimir', 'Vladimir', 'Vladimir', 'Vladimir'],
  'Volibear': ['볼리베어', 'Volibear', 'ボリベア', '不灭狂雷', '弗力貝爾', 'Volibear', 'Volibear', 'Volibear', 'Volibear', 'Volibear'],
  'Warwick': ['워윅', 'Warwick', 'ワーウィック', '祖安怒兽', '沃維克', 'Warwick', 'Warwick', 'Warwick', 'Warwick', 'Warwick'],
  'Xayah': ['자야', 'Xayah', 'ザヤ', '逆羽', '剎雅', 'Xayah', 'Xayah', 'Xayah', 'Xayah', 'Xayah'],
  'Xerath': ['제라스', 'Xerath', 'ゼラス', '远古巫灵', '齊勒斯', 'Xerath', 'Xerath', 'Xerath', 'Xerath', 'Xerath'],
  'XinZhao': ['신 짜오', 'Xin Zhao', 'シン・ジャオ', '德邦总管', '趙信', 'Xin Zhao', 'Xin Zhao', 'Xin Zhao', 'Xin Zhao', 'Xin Zhao'],
  'Yasuo': ['야스오', 'Yasuo', 'ヤスオ', '疾风剑豪', '犽宿', 'Yasuo', 'Yasuo', 'Yasuo', 'Yasuo', 'Yasuo'],
  'Yone': ['요네', 'Yone', 'ヨネ', '封魔剑魂', '犽凝', 'Yone', 'Yone', 'Yone', 'Yone', 'Yone'],
  'Yorick': ['요릭', 'Yorick', 'ヨリック', '牧魂人', '約瑞科', 'Yorick', 'Yorick', 'Yorick', 'Yorick', 'Yorick'],
  'Yunara': ['유나라', 'Yunara', 'ユナラ', '不破之誓', '尤娜拉', 'Yunara', 'Yunara', 'Yunara', 'Yunara', 'Yunara'],
  'Yuumi': ['유미', 'Yuumi', 'ユーミ', '魔法猫咪', '悠咪', 'Yuumi', 'Yuumi', 'Yuumi', 'Yuumi', 'Yuumi'],
  'Zaahen': ['자헨', 'Zaahen', 'ザーヘン', '不落魔锋', '薩亨', 'Zaahen', 'Zaahen', 'Zaahen', 'Zaahen', 'Zaahen'],
  'Zac': ['자크', 'Zac', 'ザック', '生化魔人', '札克', 'Zac', 'Zac', 'Zac', 'Zac', 'Zac'],
  'Zed': ['제드', 'Zed', 'ゼド', '影流之主', '劫', 'Zed', 'Zed', 'Zed', 'Zed', 'Zed'],
  'Zeri': ['제리', 'Zeri', 'ゼリ', '祖安花火', '婕莉', 'Zeri', 'Zeri', 'Zeri', 'Zeri', 'Zeri'],
  'Ziggs': ['직스', 'Ziggs', 'ジグス', '爆破鬼才', '希格斯', 'Ziggs', 'Ziggs', 'Ziggs', 'Ziggs', 'Ziggs'],
  'Zilean': ['질리언', 'Zilean', 'ジリアン', '时光守护者', '極靈', 'Zilean', 'Zilean', 'Zilean', 'Zilean', 'Zilean'],
  'Zoe': ['조이', 'Zoe', 'ゾーイ', '暮光星灵', '柔依', 'Zoe', 'Zoe', 'Zoe', 'Zoe', 'Zoe'],
  'Zyra': ['자이라', 'Zyra', 'ザイラ', '荆棘之兴', '枷蘿', 'Zyra', 'Zyra', 'Zyra', 'Zyra', 'Zyra'],
};


/* 디플러스 기아 공식 유튜브(@DplusKia_LOL · UCepHesz_5Lwr7qRaqjB-p1A) 재생목록
 * 2026-11-27 채널 재생목록 페이지에서 확인한 실제 ID·편수입니다. thumb 는 목록 첫 영상 썸네일. */
const DK_PLAYLISTS = [
  { id: 'PLRG5G_CO1tlo', thumb: 'XEXtPYNkPWg', n: 3,
    title: { ko: '2026 Worlds 딮터뷰', en: '2026 Worlds · DK Interview', ja: '2026 Worlds ディクインタビュー', zh: '2026 世界赛 · DK 专访', tw: '2026 世界大賽 · DK 專訪', 'vi': 'Worlds 2026 · phỏng vấn DK', es: 'Mundial 2026 · Entrevista DK', pt: 'Worlds 2026 · Entrevista DK', th: 'Worlds 2026 · สัมภาษณ์ DK', id: 'Worlds 2026 · Wawancara DK' } },
  { id: 'PLfgIi8amvN7A', thumb: 'sWtO3OSF1k4', n: 7,
    title: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' } },
  { id: 'PLqP9PZoXicPWtVT29eT2YRw2T9btvz9J7', thumb: 'xKWUGuS9Ly0', n: 28,
    title: { ko: '2026 정규시즌 딮터뷰', en: '2026 Regular Season · DK Interview', ja: '2026 レギュラーシーズン ディクインタビュー', zh: '2026 常规赛 · DK 专访', tw: '2026 例行賽 · DK 專訪', 'vi': 'Mùa thường 2026 · phỏng vấn DK', es: 'Temporada regular 2026 · Entrevista DK', pt: 'Temporada regular 2026 · Entrevista DK', th: 'ฤดูกาลปกติ 2026 · สัมภาษณ์ DK', id: 'Musim reguler 2026 · Wawancara DK' } },
  { id: 'PLqP9PZoXicPVvy4J6jfCqPzhmfgttDwXK', thumb: 'MZhN9B-TUF0', n: 7,
    title: { ko: '2026 THE MOMENT', en: '2026 THE MOMENT', ja: '2026 THE MOMENT', zh: '2026 THE MOMENT', tw: '2026 THE MOMENT', 'vi': '2026 THE MOMENT', es: '2026 THE MOMENT', pt: '2026 THE MOMENT', th: '2026 THE MOMENT', id: '2026 THE MOMENT' } },
  { id: 'PLqP9PZoXicPV1mP4PJRXtqTActh2CRK8U', thumb: 'KvNvXc_b_xU', n: 12,
    title: { ko: '2026 승리의 딮터뷰', en: '2026 Victory · DK Interview', ja: '2026 勝利のディクインタビュー', zh: '2026 胜利专访', tw: '2026 勝利專訪', 'vi': '2026 Chiến thắng · phỏng vấn DK', es: 'Victoria 2026 · Entrevista DK', pt: 'Vitória 2026 · Entrevista DK', th: 'ชัยชนะ 2026 · สัมภาษณ์ DK', id: 'Kemenangan 2026 · Wawancara DK' } },
  { id: 'PLqP9PZoXicPXPp7ovbHc5b1aB61PyARoV', thumb: '0CBrpQTp_so', n: 21,
    title: { ko: '2025 승리의 딮터뷰', en: '2025 Victory · DK Interview', ja: '2025 勝利のディクインタビュー', zh: '2025 胜利专访', tw: '2025 勝利專訪', 'vi': '2025 Chiến thắng · phỏng vấn DK', es: 'Victoria 2025 · Entrevista DK', pt: 'Vitória 2025 · Entrevista DK', th: 'ชัยชนะ 2025 · สัมภาษณ์ DK', id: 'Kemenangan 2025 · Wawancara DK' } }
];

/* 디플러스 기아 공식 채널 영상(5인과 무관한 팀 단위) — 2026-11-27 재생목록·채널에서 확인 */
const DK_VIDEOS = [
  { id: 'XEXtPYNkPWg', len: '8:10', cat: 'behind', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: '딮터뷰 · vs MKOI 스위스 3R', en: 'DK Interview · vs MKOI Swiss R3', ja: 'ディクインタビュー vs MKOI スイス3R', zh: 'DK 专访 · vs MKOI 瑞士轮 3R', tw: 'DK 專訪 · vs MKOI 瑞士輪 3R', 'vi': 'Phỏng vấn DK · vs MKOI Thụy Sĩ vòng 3', es: 'Entrevista DK · vs MKOI Suiza R3', pt: 'Entrevista DK · vs MKOI Suíça R3', th: 'สัมภาษณ์ DK · พบ MKOI สวิส R3', id: 'Wawancara DK · vs MKOI Swiss R3' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '더 높은 곳으로 — MKOI전 승리 직후', en: 'Higher still — right after beating MKOI', ja: 'もっと高い場所へ — MKOI戦勝利直後', zh: '向更高处 — 战胜 MKOI 之后', tw: '向更高處 — 戰勝 MKOI 之後', 'vi': 'Cao hơn nữa — ngay sau khi thắng MKOI', es: 'Más arriba — justo tras ganar a MKOI', pt: 'Mais alto — logo após vencer a MKOI', th: 'สูงขึ้นไปอีก — หลังชนะ MKOI', id: 'Lebih tinggi — tepat setelah menang atas MKOI' } },
  { id: 'CPVhODNOp7E', len: '24:21', cat: 'behind', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: '딮터뷰 · vs T1 스위스 2R', en: 'DK Interview · vs T1 Swiss R2', ja: 'ディクインタビュー vs T1 スイス2R', zh: 'DK 专访 · vs T1 瑞士轮 2R', tw: 'DK 專訪 · vs T1 瑞士輪 2R', 'vi': 'Phỏng vấn DK · vs T1 Thụy Sĩ vòng 2', es: 'Entrevista DK · vs T1 Suiza R2', pt: 'Entrevista DK · vs T1 Suíça R2', th: 'สัมภาษณ์ DK · พบ T1 สวิส R2', id: 'Wawancara DK · vs T1 Swiss R2' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '역전을 위한 최선의 수 — T1전', en: 'The best move to turn it around — vs T1', ja: '逆転のための最善手 — T1戦', zh: '逆转的最优解 — 对阵 T1', tw: '逆轉的最優解 — 對陣 T1', 'vi': 'Nước đi tốt nhất để lật ngược — gặp T1', es: 'La mejor jugada para darle la vuelta — vs T1', pt: 'A melhor jogada para virar — vs T1', th: 'หมากที่ดีที่สุดเพื่อพลิกเกม — พบ T1', id: 'Langkah terbaik untuk membalikkan keadaan — vs T1' } },
  { id: 'uZFyMa0gUek', len: '7:51', cat: 'behind', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: '딮터뷰 · vs G2 스위스 1R', en: 'DK Interview · vs G2 Swiss R1', ja: 'ディクインタビュー vs G2 スイス1R', zh: 'DK 专访 · vs G2 瑞士轮 1R', tw: 'DK 專訪 · vs G2 瑞士輪 1R', 'vi': 'Phỏng vấn DK · vs G2 Thụy Sĩ vòng 1', es: 'Entrevista DK · vs G2 Suiza R1', pt: 'Entrevista DK · vs G2 Suíça R1', th: 'สัมภาษณ์ DK · พบ G2 สวิส R1', id: 'Wawancara DK · vs G2 Swiss R1' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '절망 속에서도 — G2전', en: 'Even in despair — vs G2', ja: '絶望の中でも — G2戦', zh: '即使在绝望中 — 对阵 G2', tw: '即使在絕望中 — 對陣 G2', 'vi': 'Ngay cả trong tuyệt vọng — gặp G2', es: 'Incluso en la desesperación — vs G2', pt: 'Mesmo no desespero — vs G2', th: 'แม้ในความสิ้นหวัง — พบ G2', id: 'Bahkan dalam keputusasaan — vs G2' } },
  { id: 'hoFn9DSsdTQ', len: '4:14', cat: 'behind', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: '월즈 녹아웃 티저 촬영기', en: 'Worlds knockout teaser — behind the shoot', ja: 'ワールズ決勝Tティザー撮影記', zh: '世界赛淘汰赛预告拍摄记', tw: '世界大賽淘汰賽預告拍攝記', 'vi': 'Hậu trường quay teaser vòng loại trực tiếp Worlds', es: 'Teaser de eliminación del Mundial — el rodaje', pt: 'Teaser do mata-mata do Worlds — as gravações', th: 'ทีเซอร์รอบน็อคเอาท์ Worlds — เบื้องหลังการถ่าย', id: 'Teaser fase gugur Worlds — di balik syuting' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '티저 한 편에 담긴 촬영 현장', en: 'The shoot behind one teaser', ja: 'ティザー1本の撮影現場', zh: '一支预告的拍摄现场', tw: '一支預告的拍攝現場', 'vi': 'Hiện trường quay sau một teaser', es: 'El rodaje detrás de un teaser', pt: 'As gravações por trás de um teaser', th: 'เบื้องหลังการถ่ายทีเซอร์', id: 'Di balik syuting sebuah teaser' } },
  { id: 'vPqoNL7W_HM', len: '6:29', cat: 'behind', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: '테크체크 비하인드', en: 'Tech check behind', ja: 'テックチェック舞台裏', zh: '设备检查花絮', tw: '裝置檢查花絮', 'vi': 'Hậu trường kiểm tra kỹ thuật', es: 'Revisión técnica, por dentro', pt: 'Checagem técnica por dentro', th: 'เบื้องหลังเช็กเทคนิค', id: 'Di balik cek teknis' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '월즈 생존신고 — 장비 점검 비하인드', en: 'Reporting live from Worlds — gear check', ja: 'ワールズ生存報告 — 機材チェック舞台裏', zh: '世界赛报到 — 装备检查花絮', tw: '世界大賽報到 — 裝備檢查花絮', 'vi': 'Báo tin từ Worlds — hậu trường kiểm tra thiết bị', es: 'En directo desde el Mundial — revisión de equipo', pt: 'Ao vivo do Worlds — checagem de equipamento', th: 'รายงานสดจาก Worlds — เช็กอุปกรณ์', id: 'Laporan langsung dari Worlds — cek peralatan' } },
  { id: 'HO5CPhBrYlM', len: '3:49', cat: 'behind', channel: 'Dplus KIA', team: 'DK', year: 2026, player: 'smash',
    match: { ko: '텍사스는 바베큐다', en: 'Texas is barbecue', ja: 'テキサスはバーベキューだ', zh: '德州就是烧烤', tw: '德州就是燒烤', 'vi': 'Texas là BBQ', es: 'Texas es barbacoa', pt: 'O Texas é churrasco', th: 'เท็กซัสคือบาร์บีคิว', id: 'Texas itu barbekyu' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '텍사스 바베큐 먹방 — 신금재', en: 'A Texas barbecue mukbang with Smash', ja: 'テキサスBBQモッパン — シン・クムジェ', zh: '德州烧烤吃播 — 申锦财', tw: '德州燒烤吃播 — 申錦財', 'vi': 'Ăn Texas BBQ cùng Smash', es: 'Un mukbang de barbacoa tejana con Smash', pt: 'Um mukbang de churrasco texano com Smash', th: 'มุก방บาร์บีคิวเท็กซัสกับ Smash', id: 'Mukbang barbekyu Texas bersama Smash' } },
  { id: 'QJIaTC-p8pg', len: '7:19', cat: 'highlight', channel: 'Dplus KIA', team: 'DK', year: 2026, champ: ['kaisa'],
    match: { ko: '카이사 올려놓기 장인', en: "A Kai'Sa carry specialist", ja: 'カイ＝サ育成の名人', zh: '卡莎带飞达人', tw: '凱莎Carry達人', 'vi': 'Bậc thầy đưa Kai\'Sa lên đỉnh', es: 'Especialista en carrilear con Kai\'Sa', pt: 'Especialista em carregar com Kai\'Sa', th: 'ผู้เชี่ยวชาญแบกด้วย Kai\'Sa', id: 'Spesialis mengangkat dengan Kai\'Sa' },
    event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' },
    point: { ko: '카이사 하나로 게임을 올려놓는 법', en: "How to lift a game on Kai'Sa alone", ja: 'カイ＝サ1本で試合を上げる方法', zh: '用卡莎一人带起全场', tw: '用凱莎一人帶起全場', 'vi': 'Cách một con Kai\'Sa lật cả ván đấu', es: 'Cómo levantar un partido solo con Kai\'Sa', pt: 'Como levantar uma partida só com Kai\'Sa', th: 'วิธีแบกเกมด้วย Kai\'Sa คนเดียว', id: 'Cara mengangkat pertandingan hanya dengan Kai\'Sa' } },
  { id: 'MZhN9B-TUF0', len: '6:26', cat: 'madmovie', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: 'the Moment · vs T1', en: 'the Moment · vs T1', ja: 'the Moment · vs T1', zh: 'the Moment · vs T1', tw: 'the Moment · vs T1', 'vi': 'the Moment · vs T1', es: 'the Moment · vs T1', pt: 'the Moment · vs T1', th: 'the Moment · พบ T1', id: 'the Moment · vs T1' },
    event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' },
    point: { ko: '솔리드한 원딜의 순간', en: 'The moment of a rock-solid bot laner', ja: 'ソリッドなADCの瞬間', zh: '稳健射手的瞬间', tw: '穩健射手的瞬間', 'vi': 'Khoảnh khắc của xạ thủ vững chắc', es: 'El momento de un tirador sólido', pt: 'O momento de um atirador sólido', th: 'ช่วงเวลาของแครี่ที่แน่นหนา', id: 'Momen ADC yang kokoh' } },
  { id: 'FkoP2DBhFTk', len: '6:48', cat: 'madmovie', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: 'the Moment · vs GEN', en: 'the Moment · vs GEN', ja: 'the Moment · vs GEN', zh: 'the Moment · vs GEN', tw: 'the Moment · vs GEN', 'vi': 'the Moment · vs GEN', es: 'the Moment · vs GEN', pt: 'the Moment · vs GEN', th: 'the Moment · พบ GEN', id: 'the Moment · vs GEN' },
    event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' },
    point: { ko: '악어는 협곡을 지배한다', en: 'The crocodile rules the Rift', ja: 'ワニはリフトを支配する', zh: '鳄鱼统治峡谷', tw: '鱷魚統治峽谷', 'vi': 'Cá sấu thống trị Rift', es: 'El cocodrilo domina la Grieta', pt: 'O crocodilo domina a Fenda', th: 'จระเข้ครองริฟต์', id: 'Buaya menguasai Rift' } },
  { id: 'eXx3B3BZUHw', len: '4:01', cat: 'madmovie', channel: 'Dplus KIA', team: 'DK', year: 2026, player: 'showmaker',
    match: { ko: 'the Moment · vs BRO', en: 'the Moment · vs BRO', ja: 'the Moment · vs BRO', zh: 'the Moment · vs BRO', tw: 'the Moment · vs BRO', 'vi': 'the Moment · vs BRO', es: 'the Moment · vs BRO', pt: 'the Moment · vs BRO', th: 'the Moment · พบ BRO', id: 'the Moment · vs BRO' },
    event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' },
    point: { ko: '허허~ 쇼메이커ㄹrrrrr', en: 'Heh — ShowMakerrrrr', ja: 'ふふ〜ShowMakerrrrr', zh: '呵呵 — ShowMakerrrrr', tw: '呵呵 — ShowMakerrrrr', 'vi': 'Hơ hơ~ ShowMakerrrrrr', es: 'Je — ShowMakerrrrr', pt: 'Hehe — ShowMakerrrrr', th: 'เฮ่ — ShowMakerrrrr', id: 'Heh — ShowMakerrrrr' } },
  { id: 'qhC6sonTgAA', len: '6:46', cat: 'madmovie', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: 'the Moment · vs T1 플레이오프', en: 'the Moment · vs T1 Playoffs', ja: 'the Moment · vs T1 プレーオフ', zh: 'the Moment · vs T1 季后赛', tw: 'the Moment · vs T1 季後賽', 'vi': 'the Moment · vs T1 Playoffs', es: 'the Moment · vs T1 Playoffs', pt: 'the Moment · vs T1 Playoffs', th: 'the Moment · พบ T1 เพลย์ออฟ', id: 'the Moment · vs T1 Playoffs' },
    event: { ko: '2026 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' },
    point: { ko: '루시드 = 강타의 신', en: 'Lucid = god of Smite', ja: 'ルシード＝スマイトの神', zh: 'Lucid = 惩戒之神', tw: 'Lucid = 懲戒之神', 'vi': 'Lucid = thần Trừng Phạt', es: 'Lucid = dios del Castigo', pt: 'Lucid = deus do Castigo', th: 'Lucid = เทพแห่งสมายต์', id: 'Lucid = dewa Smite' } },
  { id: 'sWtO3OSF1k4', len: '3:35', cat: 'madmovie', channel: 'Dplus KIA', team: 'DK', year: 2026,
    match: { ko: 'Worlds 2026 RECAP', en: 'Worlds 2026 RECAP', ja: 'Worlds 2026 RECAP', zh: 'Worlds 2026 RECAP', tw: 'Worlds 2026 RECAP', 'vi': 'TỔNG KẾT Worlds 2026', es: 'RESUMEN del Mundial 2026', pt: 'RESUMO do Worlds 2026', th: 'สรุป Worlds 2026', id: 'REKAP Worlds 2026' },
    event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    point: { ko: '2026 월즈 3분 요약', en: 'Worlds 2026 in three minutes', ja: '2026 ワールズ 3分まとめ', zh: '2026 世界赛三分钟回顾', tw: '2026 世界大賽三分鐘回顧', 'vi': 'Worlds 2026 trong ba phút', es: 'El Mundial 2026 en tres minutos', pt: 'O Worlds 2026 em três minutos', th: 'Worlds 2026 ในสามนาที', id: 'Worlds 2026 dalam tiga menit' } },
      { id: '2qBeeX0Yr1c', len: '5:43', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: '8강전의 각오', en: 'Quarterfinal resolve', ja: '準々決勝への覚悟', zh: '八强战的决心', tw: '八強戰的決心', 'vi': 'Quyết tâm trước trận tứ kết', es: 'Determinación de cuartos', pt: 'Determinação para as quartas', th: 'ความมุ่งมั่นรอบ 8 ทีม', id: 'Tekad perempat final' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'behind', point: { ko: '올해 더 오래', en: 'Longer this year', ja: '今年はもっと長く', zh: '今年走得更远', tw: '今年走得更遠', 'vi': 'Năm nay đi xa hơn', es: 'Más lejos este año', pt: 'Mais longe este ano', th: 'ไปได้ไกลกว่าปีก่อน', id: 'Lebih jauh tahun ini' } },
      { id: '4TBsieLM6p8', len: '5:53', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Worlds 2026 vs MKOI', en: 'Worlds 2026 vs MKOI', ja: 'Worlds 2026 vs MKOI', zh: 'Worlds 2026 vs MKOI', tw: 'Worlds 2026 vs MKOI', 'vi': 'Worlds 2026 vs MKOI', es: 'Mundial 2026 vs MKOI', pt: 'Worlds 2026 vs MKOI', th: 'Worlds 2026 พบ MKOI', id: 'Worlds 2026 vs MKOI' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'behind', point: { ko: 'cvMax의 시선 — MKOI전', en: 'cvMax\'s view — vs MKOI', ja: 'cvMaxの視点 — MKOI戦', zh: 'cvMax 的视角 — 对阵 MKOI', tw: 'cvMax 的視角 — 對陣 MKOI', 'vi': 'Góc nhìn của cvMax — gặp MKOI', es: 'La mirada de cvMax — vs MKOI', pt: 'O olhar de cvMax — vs MKOI', th: 'มุมมองของ cvMax — พบ MKOI', id: 'Pandangan cvMax — vs MKOI' } },
      { id: 'VVifvKabX2o', len: '13:34', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'behind', point: { ko: '우리가 담고 싶은 한 장의 사진', en: 'The photo we wanted to capture', ja: '僕たちが収めたかった一枚', zh: '我们想留下的一张照片', tw: '我們想留下的一張照片', 'vi': 'Bức ảnh chúng tôi muốn lưu lại', es: 'La foto que queríamos capturar', pt: 'A foto que queríamos registrar', th: 'ภาพที่เราอยากเก็บไว้', id: 'Foto yang ingin kami abadikan' } },
      { id: 'XLHo3AGRFFo', len: '9:02', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Worlds 2026', en: 'Worlds 2026', ja: 'Worlds 2026', zh: 'Worlds 2026', tw: 'Worlds 2026', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'behind', point: { ko: '비상', en: 'Take flight', ja: '飛翔', zh: '起飞', tw: '起飛', 'vi': 'Cất cánh', es: 'Alza el vuelo', pt: 'Alce o voo', th: 'ทะยานขึ้น', id: 'Terbang tinggi' } },
      { id: 'oHHKuHevgqY', len: '10:44', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Dplus KIA', en: 'Dplus KIA', ja: 'Dplus KIA', zh: 'Dplus KIA', tw: 'Dplus KIA', 'vi': 'Dplus KIA', es: 'Dplus KIA', pt: 'Dplus KIA', th: 'Dplus KIA', id: 'Dplus KIA' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['olaf'], point: { ko: '올라프의 신이야', en: 'He is the god of Olaf', ja: 'オラフの神だ', zh: '他就是奥拉夫之神', tw: '他就是奧拉夫之神', 'vi': 'Thần Olaf đây rồi', es: 'Es el dios de Olaf', pt: 'Ele é o deus do Olaf', th: 'เขาคือเทพแห่ง Olaf', id: 'Dia dewa Olaf' } },
      { id: '8qCCO2ria9Q', len: '9:55', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Dplus KIA', en: 'Dplus KIA', ja: 'Dplus KIA', zh: 'Dplus KIA', tw: 'Dplus KIA', 'vi': 'Dplus KIA', es: 'Dplus KIA', pt: 'Dplus KIA', th: 'Dplus KIA', id: 'Dplus KIA' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['nasus'], point: { ko: '나서스 장인을 꿈꾼다', en: 'Dreaming of becoming a Nasus master', ja: 'ナサスの達人を夢見る', zh: '梦想成为内瑟斯大师', tw: '夢想成為內瑟斯大師', 'vi': 'Mơ thành bậc thầy Nasus', es: 'Soñando con ser un maestro de Nasus', pt: 'Sonhando em ser mestre de Nasus', th: 'ฝันอยากเป็นเทพ Nasus', id: 'Bermimpi jadi master Nasus' } },
      { id: 'GRD1DpMqoSE', len: '9:23', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Dplus KIA', en: 'Dplus KIA', ja: 'Dplus KIA', zh: 'Dplus KIA', tw: 'Dplus KIA', 'vi': 'Dplus KIA', es: 'Dplus KIA', pt: 'Dplus KIA', th: 'Dplus KIA', id: 'Dplus KIA' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'highlight', champ: ['kled'], point: { ko: '클레드=시우', en: 'Kled = Siwoo', ja: 'クレッド＝シウ', zh: '克烈＝时雨', tw: '克雷德＝時雨', 'vi': 'Kled = Siwoo', es: 'Kled = Siwoo', pt: 'Kled = Siwoo', th: 'Kled = Siwoo', id: 'Kled = Siwoo' } },
      { id: 'xKWUGuS9Ly0', len: '3:37', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'madmovie', point: { ko: '이 모든 노력들이 모였을 때', en: 'When all this effort comes together', ja: 'この努力がすべて重なったとき', zh: '当所有努力汇聚之时', tw: '當所有努力匯聚之時', 'vi': 'Khi mọi nỗ lực này hội tụ', es: 'Cuando todo este esfuerzo se junta', pt: 'Quando todo esse esforço se junta', th: 'เมื่อความพยายามทั้งหมดมารวมกัน', id: 'Saat semua usaha ini bersatu' } },
      { id: 'L0AZFNqGqq4', len: '52:23', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'Dplus KIA', en: 'Dplus KIA', ja: 'Dplus KIA', zh: 'Dplus KIA', tw: 'Dplus KIA', 'vi': 'Dplus KIA', es: 'Dplus KIA', pt: 'Dplus KIA', th: 'Dplus KIA', id: 'Dplus KIA' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'madmovie', point: { ko: 'Dplus KIA의 심장, 그가 꿈꾸는 무대', en: 'The heart of Dplus KIA, the stage he dreams of', ja: 'Dplus KIAの心、彼が見る夢の舞台', zh: 'Dplus KIA 的心脏，他梦想的舞台', tw: 'Dplus KIA 的心臟，他夢想的舞臺', 'vi': 'Trái tim của Dplus KIA, sân khấu anh hằng mơ', es: 'El corazón de Dplus KIA, el escenario que sueña', pt: 'O coração da Dplus KIA, o palco que ele sonha', th: 'หัวใจของ Dplus KIA เวทีที่เขาฝันถึง', id: 'Jantung Dplus KIA, panggung yang ia impikan' } },
      { id: 'MX_D9Dma5zc', len: '7:32', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'T1전 복기', en: 'Reviewing the T1 series', ja: 'T1戦の復習', zh: '复盘 T1 之战', tw: '覆盤 T1 之戰', 'vi': 'Xem lại loạt trận với T1', es: 'Repaso de la serie contra T1', pt: 'Revisão da série contra a T1', th: 'ย้อนดูซีรีส์กับ T1', id: 'Ulas ulang seri vs T1' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'behind', point: { ko: '상승을 위한 리마인드', en: 'A reminder to climb', ja: '上昇のためのリマインド', zh: '为上升而复盘', tw: '為上升而覆盤', 'vi': 'Lời nhắc để vươn lên', es: 'Un recordatorio para subir', pt: 'Um lembrete para subir', th: 'เตือนใจให้ไต่ขึ้น', id: 'Pengingat untuk naik' } },
      { id: 'xs8v6jZPpV8', len: '9:47', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: '2026 EWC vs GEN', en: '2026 EWC vs GEN', ja: '2026 EWC vs GEN', zh: '2026 EWC vs GEN', tw: '2026 EWC vs GEN', 'vi': 'EWC 2026 vs GEN', es: 'EWC 2026 vs GEN', pt: 'EWC 2026 vs GEN', th: 'EWC 2026 พบ GEN', id: 'EWC 2026 vs GEN' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'behind', point: { ko: 'GEN전 밴픽 비하인드', en: 'Behind the draft vs GEN', ja: 'GEN戦ドラフトの舞台裏', zh: '对阵 GEN 的 BP 花絮', tw: '對陣 GEN 的 BP 花絮', 'vi': 'Hậu trường cấm chọn gặp GEN', es: 'La previa del draft vs GEN', pt: 'Nos bastidores do draft vs GEN', th: 'เบื้องหลังการดราฟต์กับ GEN', id: 'Di balik draft vs GEN' } },
      { id: 'e3RyJXpwLPg', len: '6:51', channel: 'Dplus KIA', team: 'DK', year: 2025, match: { ko: '2025 워크숍 스케치', en: '2025 workshop sketch', ja: '2025 ワークショップスケッチ', zh: '2025 研讨会花絮', tw: '2025 研討會花絮', 'vi': 'Ký họa buổi workshop 2025', es: 'Esbozo del taller de 2025', pt: 'Esboço do workshop de 2025', th: 'สเก็ตช์เวิร์กช็อป 2025', id: 'Sketsa workshop 2025' }, event: { ko: 'Dplus KIA 공식 유튜브', en: 'Dplus KIA official YouTube', ja: 'Dplus KIA 公式YouTube', zh: 'Dplus KIA 官方 YouTube', tw: 'Dplus KIA 官方 YouTube', 'vi': 'YouTube chính thức Dplus KIA', es: 'YouTube oficial de Dplus KIA', pt: 'YouTube oficial da Dplus KIA', th: 'ยูทูบทางการ Dplus KIA', id: 'YouTube resmi Dplus KIA' }, tags: [], cat: 'behind', point: { ko: '케스파컵 워크숍 비하인드', en: 'KeSPA Cup workshop behind', ja: 'KeSPAカップ ワークショップ舞台裏', zh: 'KeSPA 杯研讨会花絮', tw: 'KeSPA 盃研討會花絮', 'vi': 'Hậu trường workshop KeSPA Cup', es: 'El taller de la KeSPA Cup, por dentro', pt: 'O workshop da KeSPA Cup por dentro', th: 'เบื้องหลังเวิร์กช็อป KeSPA Cup', id: 'Di balik workshop KeSPA Cup' } },
      { id: 'LaM1No-TI2E', len: '23:27', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs HLE · GEN R4', en: 'vs HLE · GEN R4', ja: 'vs HLE · GEN R4', zh: 'vs HLE · GEN R4', tw: 'vs HLE · GEN R4', 'vi': 'vs HLE · GEN vòng 4', es: 'vs HLE · GEN R4', pt: 'vs HLE · GEN R4', th: 'พบ HLE · GEN R4', id: 'vs HLE · GEN R4' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'behind', point: { ko: '플레이오프를 향해', en: 'Toward the playoffs', ja: 'プレーオフに向かって', zh: '向着季后赛', tw: '向著季後賽', 'vi': 'Hướng tới playoffs', es: 'Hacia los playoffs', pt: 'Rumo aos playoffs', th: 'มุ่งสู่เพลย์ออฟ', id: 'Menuju playoff' } },
      { id: 'ppVsMRqpOF4', len: '20:02', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs KT R3', en: 'vs KT R3', ja: 'vs KT R3', zh: 'vs KT R3', tw: 'vs KT R3', 'vi': 'vs KT vòng 3', es: 'vs KT R3', pt: 'vs KT R3', th: 'พบ KT R3', id: 'vs KT R3' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'behind', point: { ko: '정규 시즌 R3를 마치며', en: 'Closing out regular season round 3', ja: 'レギュラーR3を終えて', zh: '常规赛第三轮收官', tw: '例行賽第三輪收官', 'vi': 'Khép lại vòng 3 mùa thường', es: 'Cerrando la ronda 3 de la temporada regular', pt: 'Fechando a rodada 3 da temporada regular', th: 'ปิดรอบ 3 ของฤดูกาลปกติ', id: 'Menutup ronde 3 musim reguler' } },
      { id: 'hIllcAXbSww', len: '14:01', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs T1 R4', en: 'vs T1 R4', ja: 'vs T1 R4', zh: 'vs T1 R4', tw: 'vs T1 R4', 'vi': 'vs T1 vòng 4', es: 'vs T1 R4', pt: 'vs T1 R4', th: 'พบ T1 R4', id: 'vs T1 R4' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'behind', point: { ko: 'cvMax가 경기력 칭찬하는 14분', en: 'Fourteen minutes of cvMax praising the team', ja: 'cvMaxが戦いぶりを褒める14分', zh: 'cvMax 夸赞队伍的十四分钟', tw: 'cvMax 誇讚隊伍的十四分鐘', 'vi': '14 phút cvMax khen màn trình diễn', es: 'Catorce minutos de cvMax elogiando al equipo', pt: 'Quatorze minutos de cvMax elogiando o time', th: '14 นาทีที่ cvMax ชมทีม', id: 'Empat belas menit cvMax memuji tim' } },
      { id: 'PkuGPs18zLo', len: '25:41', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs T1 R4', en: 'vs T1 R4', ja: 'vs T1 R4', zh: 'vs T1 R4', tw: 'vs T1 R4', 'vi': 'vs T1 vòng 4', es: 'vs T1 R4', pt: 'vs T1 R4', th: 'พบ T1 R4', id: 'vs T1 R4' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'behind', point: { ko: '라이브러리 메이커', en: 'Library Maker', ja: 'ライブラリーメーカー', zh: '图书馆 Maker', tw: '圖書館 Maker', 'vi': 'Library Maker', es: 'Library Maker', pt: 'Library Maker', th: 'Library Maker', id: 'Library Maker' } },
      { id: 'M7fLebmE9KE', len: '10:28', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs KT R2', en: 'vs KT R2', ja: 'vs KT R2', zh: 'vs KT R2', tw: 'vs KT R2', 'vi': 'vs KT vòng 2', es: 'vs KT R2', pt: 'vs KT R2', th: 'พบ KT R2', id: 'vs KT R2' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'behind', point: { ko: '기본으로 돌아가기', en: 'Back to basics', ja: '基本に立ち返る', zh: '回归基本功', tw: '迴歸基本功', 'vi': 'Trở về với điều cơ bản', es: 'Vuelta a lo básico', pt: 'De volta ao básico', th: 'กลับสู่พื้นฐาน', id: 'Kembali ke dasar' } },
      { id: 'VpwEO3OH3YE', len: '29:51', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs KT P.O.', en: 'vs KT P.O.', ja: 'vs KT P.O.', zh: 'vs KT P.O.', tw: 'vs KT P.O.', 'vi': 'vs KT Playoffs', es: 'vs KT Playoffs', pt: 'vs KT Playoffs', th: 'พบ KT เพลย์ออฟ', id: 'vs KT Playoff' }, event: { ko: '2026 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: [], cat: 'behind', point: { ko: '가장 큰 목표를 향해', en: 'Toward the biggest goal', ja: '最大の目標へ', zh: '向着最大的目标', tw: '向著最大的目標', 'vi': 'Hướng tới mục tiêu lớn nhất', es: 'Hacia el objetivo más grande', pt: 'Rumo ao maior objetivo', th: 'มุ่งสู่เป้าหมายที่ใหญ่ที่สุด', id: 'Menuju tujuan terbesar' } },
      { id: 'jjJhw_s06ww', len: '11:05', channel: 'Dplus KIA', team: 'DK', year: 2026, match: { ko: 'vs DRX 플레이오프', en: 'vs DRX playoffs', ja: 'vs DRX プレーオフ', zh: 'vs DRX 季后赛', tw: 'vs DRX 季後賽', 'vi': 'vs DRX Playoffs', es: 'vs DRX Playoffs', pt: 'vs DRX Playoffs', th: 'พบ DRX เพลย์ออฟ', id: 'vs DRX Playoff' }, event: { ko: '2026 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: [], cat: 'behind', point: { ko: 'Better Than Yesterday', en: 'Better than yesterday', ja: '昨日より良い自分', zh: '比昨天更好', tw: '比昨天更好', 'vi': 'Tốt hơn chính mình hôm qua', es: 'Mejor que ayer', pt: 'Melhor que ontem', th: 'ดีกว่าเมื่อวาน', id: 'Lebih baik dari kemarin' } },
      { id: '1i-7BEu3EOc', len: '4:52', channel: 'LCK', team: 'DK', year: 2026, match: { ko: '스위스 Day1-4 매드무비', en: 'Swiss Day 1-4 montage', ja: 'スイス Day1-4 マッドムービー', zh: '瑞士轮 Day1-4 剪辑', tw: '瑞士輪 Day1-4 剪輯', 'vi': 'Montage Thụy Sĩ ngày 1-4', es: 'Montaje de los días 1-4 suizos', pt: 'Montagem dos dias 1-4 suíços', th: 'มอนทาจสวิสวันที่ 1-4', id: 'Montase Hari 1-4 Swiss' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'madmovie', point: { ko: '디플러스 한방기아', en: 'One-shot KIA', ja: 'Dplus 一撃KIA', zh: 'Dplus 一击KIA', tw: 'Dplus 一擊KIA', 'vi': 'Dplus một đòn hạ gục', es: 'KIA de un solo golpe', pt: 'KIA de um golpe só', th: 'KIA ช็อตเดียว', id: 'KIA satu pukulan' } },
      { id: 'mJYUy1SK_N8', len: '14:19', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK vs T1 · 스위스 Day2', en: 'DK vs T1 · Swiss Day 2', ja: 'DK vs T1 スイス Day2', zh: 'DK vs T1 · 瑞士轮 Day2', tw: 'DK vs T1 · 瑞士輪 Day2', 'vi': 'DK vs T1 · Thụy Sĩ ngày 2', es: 'DK vs T1 · Día 2 suizo', pt: 'DK vs T1 · Dia 2 suíço', th: 'DK vs T1 · สวิสวันที่ 2', id: 'DK vs T1 · Hari 2 Swiss' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: '월즈 스위스, DK vs T1', en: 'Worlds Swiss: DK vs T1', ja: 'ワールズ スイス DK vs T1', zh: '世界赛瑞士轮 DK vs T1', tw: '世界大賽瑞士輪 DK vs T1', 'vi': 'Thụy Sĩ Worlds: DK vs T1', es: 'Suizo del Mundial: DK vs T1', pt: 'Suíço do Worlds: DK vs T1', th: 'สวิส Worlds: DK vs T1', id: 'Swiss Worlds: DK vs T1' } },
      { id: 's634hzsM2M4', len: '11:38', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK vs G2 · 스위스 Day1', en: 'DK vs G2 · Swiss Day 1', ja: 'DK vs G2 スイス Day1', zh: 'DK vs G2 · 瑞士轮 Day1', tw: 'DK vs G2 · 瑞士輪 Day1', 'vi': 'DK vs G2 · Thụy Sĩ ngày 1', es: 'DK vs G2 · Día 1 suizo', pt: 'DK vs G2 · Dia 1 suíço', th: 'DK vs G2 · สวิสวันที่ 1', id: 'DK vs G2 · Hari 1 Swiss' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: '월즈 첫 경기, DK vs G2', en: 'Worlds opener: DK vs G2', ja: 'ワールズ初戦 DK vs G2', zh: '世界赛首战 DK vs G2', tw: '世界大賽首戰 DK vs G2', 'vi': 'Trận mở màn Worlds: DK vs G2', es: 'Estreno del Mundial: DK vs G2', pt: 'Estreia do Worlds: DK vs G2', th: 'นัดเปิด Worlds: DK vs G2', id: 'Laga pembuka Worlds: DK vs G2' } },
      { id: 'KtSUQSaAgQg', len: '31:12', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'MKOI vs DK · 스위스 Day3', en: 'MKOI vs DK · Swiss Day 3', ja: 'MKOI vs DK スイス Day3', zh: 'MKOI vs DK · 瑞士轮 Day3', tw: 'MKOI vs DK · 瑞士輪 Day3', 'vi': 'MKOI vs DK · Thụy Sĩ ngày 3', es: 'MKOI vs DK · Día 3 suizo', pt: 'MKOI vs DK · Dia 3 suíço', th: 'MKOI vs DK · สวิสวันที่ 3', id: 'MKOI vs DK · Hari 3 Swiss' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: 'MKOI전 3세트 승부', en: 'A three-game battle with MKOI', ja: 'MKOI戦 3試合の勝負', zh: '与 MKOI 的三局鏖战', tw: '與 MKOI 的三局鏖戰', 'vi': 'Trận chiến ba ván với MKOI', es: 'Una batalla de tres juegos con MKOI', pt: 'Uma batalha de três jogos com a MKOI', th: 'ศึกสามเกมกับ MKOI', id: 'Pertarungan tiga game dengan MKOI' } },
      { id: 'q4T4DD_SXVg', len: '8:06', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'MKOI vs DK · 2세트', en: 'MKOI vs DK · Game 2', ja: 'MKOI vs DK 第2試合', zh: 'MKOI vs DK · 第2局', tw: 'MKOI vs DK · 第2局', 'vi': 'MKOI vs DK · Ván 2', es: 'MKOI vs DK · Juego 2', pt: 'MKOI vs DK · Jogo 2', th: 'MKOI vs DK · เกมที่ 2', id: 'MKOI vs DK · Game 2' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: '서늘하고 묵직한 한 방', en: 'A cool, heavy blow', ja: '冷たく重い一撃', zh: '冷静而沉重的一击', tw: '冷靜而沉重的一擊', 'vi': 'Một đòn lạnh và nặng', es: 'Un golpe frío y pesado', pt: 'Um golpe frio e pesado', th: 'หมัดหนักและเย็นเยียบ', id: 'Pukulan dingin yang berat' } },
      { id: 'NbvXmaYKLDI', len: '45:18', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'BLG vs DK · 8강 Day3', en: 'BLG vs DK · Quarters Day 3', ja: 'BLG vs DK 準々決勝 Day3', zh: 'BLG vs DK · 八强 Day3', tw: 'BLG vs DK · 八強 Day3', 'vi': 'BLG vs DK · Tứ kết ngày 3', es: 'BLG vs DK · Día 3 de cuartos', pt: 'BLG vs DK · Dia 3 das quartas', th: 'BLG vs DK · วันที่ 3 รอบ 8 ทีม', id: 'BLG vs DK · Hari 3 perempat final' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: '8강 BLG전, 마지막까지', en: 'Quarterfinal vs BLG, to the last', ja: '準々決勝 BLG戦、最後まで', zh: '八强对阵 BLG，战斗到底', tw: '八強對陣 BLG，戰鬥到底', 'vi': 'Tứ kết gặp BLG, đến phút cuối', es: 'Cuartos contra BLG, hasta el final', pt: 'Quartas contra a BLG, até o fim', th: 'รอบ 8 ทีมกับ BLG จนถึงนัดสุดท้าย', id: 'Perempat final vs BLG, sampai akhir' } },
      { id: 'lyhJoGKKaOc', len: '11:53', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'BLG vs DK · 1세트', en: 'BLG vs DK · Game 1', ja: 'BLG vs DK 第1試合', zh: 'BLG vs DK · 第1局', tw: 'BLG vs DK · 第1局', 'vi': 'BLG vs DK · Ván 1', es: 'BLG vs DK · Juego 1', pt: 'BLG vs DK · Jogo 1', th: 'BLG vs DK · เกมที่ 1', id: 'BLG vs DK · Game 1' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: '갈! — BLG전 1세트', en: 'Go! — game 1 vs BLG', ja: 'ゴー！— BLG戦第1試合', zh: '冲！— 对阵 BLG 第一局', tw: '衝！— 對陣 BLG 第一局', 'vi': 'Tiến lên! — ván 1 gặp BLG', es: '¡Vamos! — juego 1 vs BLG', pt: 'Vai! — jogo 1 vs BLG', th: 'ลุย! — เกม 1 พบ BLG', id: 'Ayo! — game 1 vs BLG' } },
      { id: 'Ob_bvHQ8kgA', len: '10:06', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'BLG vs DK · 2세트', en: 'BLG vs DK · Game 2', ja: 'BLG vs DK 第2試合', zh: 'BLG vs DK · 第2局', tw: 'BLG vs DK · 第2局', 'vi': 'BLG vs DK · Ván 2', es: 'BLG vs DK · Juego 2', pt: 'BLG vs DK · Jogo 2', th: 'BLG vs DK · เกมที่ 2', id: 'BLG vs DK · Game 2' }, event: { ko: '2026 월드 챔피언십', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 世界赛', tw: '2026 世界大賽', 'vi': 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' }, tags: [], cat: 'highlight', point: { ko: '노룩 스킬샷 — BLG전 2세트', en: 'No-look skillshot — game 2 vs BLG', ja: 'ノールックスキルショット — BLG戦第2試合', zh: '盲视野技能 — 对阵 BLG 第二局', tw: '盲視野技能 — 對陣 BLG 第二局', 'vi': 'Chiêu không nhìn — ván 2 gặp BLG', es: 'Skillshot sin mirar — juego 2 vs BLG', pt: 'Skillshot sem olhar — jogo 2 vs BLG', th: 'สกิลช็อตไม่มอง — เกม 2 พบ BLG', id: 'Skillshot tanpa lihat — game 2 vs BLG' } },
      { id: 'ZYP5QHpxPVQ', len: '10:10', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'BFX vs DK · 5세트', en: 'BFX vs DK · Game 5', ja: 'BFX vs DK 第5試合', zh: 'BFX vs DK · 第5局', tw: 'BFX vs DK · 第5局', 'vi': 'BFX vs DK · Ván 5', es: 'BFX vs DK · Juego 5', pt: 'BFX vs DK · Jogo 5', th: 'BFX vs DK · เกมที่ 5', id: 'BFX vs DK · Game 5' }, event: { ko: '2026 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: [], cat: 'highlight', point: { ko: 'BFX전 5세트, 복수 성공', en: 'Game 5 vs BFX: revenge delivered', ja: 'BFX戦第5試合、リベンジ成功', zh: '对阵 BFX 第五局，复仇成功', tw: '對陣 BFX 第五局，復仇成功', 'vi': 'Ván 5 gặp BFX: phục thù thành công', es: 'Juego 5 vs BFX: venganza cumplida', pt: 'Jogo 5 vs BFX: vingança feita', th: 'เกม 5 พบ BFX: แก้แค้นสำเร็จ', id: 'Game 5 vs BFX: balas dendam tuntas' } },
      { id: 'FAQi_3yUqqc', len: '12:57', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'T1 vs DK · 1세트', en: 'T1 vs DK · Game 1', ja: 'T1 vs DK 第1試合', zh: 'T1 vs DK · 第1局', tw: 'T1 vs DK · 第1局', 'vi': 'T1 vs DK · Ván 1', es: 'T1 vs DK · Juego 1', pt: 'T1 vs DK · Jogo 1', th: 'T1 vs DK · เกมที่ 1', id: 'T1 vs DK · Game 1' }, event: { ko: '2026 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: [], cat: 'highlight', point: { ko: '원콤맨 — T1전 1세트', en: 'One-combo man — game 1 vs T1', ja: 'ワンコンボマン — T1戦第1試合', zh: '一套带走 — 对阵 T1 第一局', tw: '一套帶走 — 對陣 T1 第一局', 'vi': 'One-combo man — ván 1 gặp T1', es: 'El hombre del combo — juego 1 vs T1', pt: 'O homem do combo — jogo 1 vs T1', th: 'ชายผู้คอมโบเดียว — เกม 1 พบ T1', id: 'Si tukang kombo — game 1 vs T1' } },
      { id: 'DqRhieiuBH8', len: '10:40', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'KT vs DK · 1세트', en: 'KT vs DK · Game 1', ja: 'KT vs DK 第1試合', zh: 'KT vs DK · 第1局', tw: 'KT vs DK · 第1局', 'vi': 'KT vs DK · Ván 1', es: 'KT vs DK · Juego 1', pt: 'KT vs DK · Jogo 1', th: 'KT vs DK · เกมที่ 1', id: 'KT vs DK · Game 1' }, event: { ko: '2026 LCK 플레이오프', en: '2026 LCK Playoffs', ja: '2026 LCK プレーオフ', zh: '2026 LCK 季后赛', tw: '2026 LCK 季後賽', 'vi': 'Playoffs LCK 2026', es: 'Playoffs de la LCK 2026', pt: 'Playoffs da LCK 2026', th: 'เพลย์ออฟ LCK 2026', id: 'Playoff LCK 2026' }, tags: [], cat: 'highlight', point: { ko: 'KT전 1세트', en: 'Game 1 vs KT', ja: 'KT戦第1試合', zh: '对阵 KT 第一局', tw: '對陣 KT 第一局', 'vi': 'Ván 1 gặp KT', es: 'Juego 1 vs KT', pt: 'Jogo 1 vs KT', th: 'เกม 1 พบ KT', id: 'Game 1 vs KT' } },
      { id: 'rRz9GG-h96o', len: '13:12', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'DK vs HLE · 1세트', en: 'DK vs HLE · Game 1', ja: 'DK vs HLE 第1試合', zh: 'DK vs HLE · 第1局', tw: 'DK vs HLE · 第1局', 'vi': 'DK vs HLE · Ván 1', es: 'DK vs HLE · Juego 1', pt: 'DK vs HLE · Jogo 1', th: 'DK vs HLE · เกมที่ 1', id: 'DK vs HLE · Game 1' }, event: { ko: '2026 LCK', en: '2026 LCK', ja: '2026 LCK', zh: '2026 LCK', tw: '2026 LCK', 'vi': 'LCK 2026', es: 'LCK 2026', pt: 'LCK 2026', th: 'LCK 2026', id: 'LCK 2026' }, tags: [], cat: 'highlight', point: { ko: '오직 원딜만 — HLE전 1세트', en: 'Only the ADC — game 1 vs HLE', ja: 'ADCだけ — HLE戦第1試合', zh: '只靠射手 — 对阵 HLE 第一局', tw: '只靠射手 — 對陣 HLE 第一局', 'vi': 'Chỉ xạ thủ — ván 1 gặp HLE', es: 'Solo el tirador — juego 1 vs HLE', pt: 'Só o atirador — jogo 1 vs HLE', th: 'มีแค่แครี่ — เกม 1 พบ HLE', id: 'Hanya ADC — game 1 vs HLE' } },
      { id: 'yX9hjlJAS8w', len: '9:34', channel: 'LCK', team: 'DK', year: 2026, match: { ko: 'T1 vs DK · 5세트', en: 'T1 vs DK · Game 5', ja: 'T1 vs DK 第5試合', zh: 'T1 vs DK · 第5局', tw: 'T1 vs DK · 第5局', 'vi': 'T1 vs DK · Ván 5', es: 'T1 vs DK · Juego 5', pt: 'T1 vs DK · Jogo 5', th: 'T1 vs DK · เกมที่ 5', id: 'T1 vs DK · Game 5' }, event: { ko: '2026 LCK 컵 플레이오프', en: '2026 LCK Cup Playoffs', ja: '2026 LCKカップ プレーオフ', zh: '2026 LCK 杯 季后赛', tw: '2026 LCK 盃 季後賽', 'vi': 'Playoffs LCK Cup 2026', es: 'Playoffs de la LCK Cup 2026', pt: 'Playoffs da LCK Cup 2026', th: 'เพลย์ออฟ LCK Cup 2026', id: 'Playoff LCK Cup 2026' }, tags: [], cat: 'highlight', point: { ko: '강타의 신 — T1전 5세트', en: 'God of Smite — game 5 vs T1', ja: 'スマイトの神 — T1戦第5試合', zh: '惩戒之神 — 对阵 T1 第五局', tw: '懲戒之神 — 對陣 T1 第五局', 'vi': 'Thần Trừng Phạt — ván 5 gặp T1', es: 'Dios del Castigo — juego 5 vs T1', pt: 'Deus do Castigo — jogo 5 vs T1', th: 'เทพแห่งสมายต์ — เกม 5 พบ T1', id: 'Dewa Smite — game 5 vs T1' } },
];

/* 소환사 주문 이름 (Riot 은 숫자 id → 영어 이름만 줍니다. 화면에서 네 언어로 바꿔 씁니다) */
const SPELLS = {
  'Flash': ['점멸', 'Flash', 'フラッシュ', '闪现'],
  'Teleport': ['순간이동', 'Teleport', 'テレポート', '传送'],
  'Ignite': ['점화', 'Ignite', 'イグナイト', '引燃'],
  'Ghost': ['유체화', 'Ghost', 'ゴースト', '幽灵疾步'],
  'Heal': ['회복', 'Heal', 'ヒール', '治疗术'],
  'Smite': ['강타', 'Smite', 'スマイト', '惩戒'],
  'Barrier': ['방어막', 'Barrier', 'バリア', '屏障'],
  'Exhaust': ['탈진', 'Exhaust', '疲労', '虚弱'],
  'Cleanse': ['정화', 'Cleanse', 'クレンズ', '净化'],
  'Mark': ['표식', 'Mark', 'マーク', '标记'],
  'Snowball': ['눈덩이', 'Snowball', 'スノーボール', '雪球'],
  /* 시안 — 아레나 3v3 도주 스펠(2201) */
  'Flee': ['도주', 'Flee', 'Flee', 'Flee']
};

/* 홈 상단 이벤트 · D-DAY (2026-11-28 확인)
 *  - 2026 하이원 e스포츠 대상: 본선 팬 투표 11.23 ~ 12.04 23:59 (마이원픽 1일 1회 무료) · 시상식 12.17(목) 15:00
 *  - 2026 LCK 어워드: 12월 16일(수) 치지직 롤파크 개최 · CHZZK/SOOP 생중계 (라이엇 게임즈 11-05 발표)
 *    정규 시즌 부문은 8월 발표(스매쉬 신인왕·김대호 감독상·카나비 1st·딜라이트 2nd·쇼메이커 3rd),
 *    팬 팀 투표(업비트 ALL-TIME HIGH)는 11-26 23:59 마감, 올해의 선수·포지션별 선수는 시상식 당일 공개.
 *  - 2027 LCK 컵: 개막일 공식 발표 전(1월~2월 예정) — 2026 시즌 개막일(1/14)을 기준으로 '예상' 카운트다운만 표시합니다.
 *  날짜가 확정되거나 새 이벤트가 생기면 이 표만 고치면 됩니다. (지난 이벤트는 앱이 자동으로 숨깁니다) */
const EVENTS = [
  {
    id: 'hiwon-awards-2026',
    date: '2026-12-04',
    kind: 'vote',
    title: {
      ko: '2026 하이원 e스포츠 대상 투표',
      en: '2026 High1 Esports Awards vote',
      ja: '2026 High1 eスポーツ大賞 投票',
      zh: '2026 High1 电竞大奖投票', tw: '2026 High1 電競大獎投票', 'vi': 'Bình chọn Giải thưởng Esports High1 2026', es: 'Voto de los High1 Esports Awards 2026', pt: 'Votação do High1 Esports Awards 2026', th: 'โหวต High1 Esports Awards 2026', id: 'Voting High1 Esports Awards 2026' },
    sub: {
      ko: '인기상 쇼메이커 · 신인상 스매쉬',
      en: 'ShowMaker for Popularity · Smash for Rookie',
      ja: '人気賞ShowMaker・新人賞Smash',
      zh: '人气奖 ShowMaker · 新人奖 Smash', tw: '人氣獎 ShowMaker · 新人獎 Smash', 'vi': 'ShowMaker hạng Yêu thích · Smash Tân binh', es: 'ShowMaker a popularidad · Smash a novato', pt: 'ShowMaker em popularidade · Smash em novato', th: 'ShowMaker สายยอดนิยม · Smash สายรุกกี้', id: 'ShowMaker untuk Popularitas · Smash untuk Rookie' },
    note: {
      ko: '12.04 마감 · 마이원픽 1일 1회 무료 투표',
      en: 'Closes 12/4 · one free My1Pick vote a day',
      ja: '12/4締切・マイワンピックで1日1回無料投票',
      zh: '12/4 截止 · My1Pick 每日免费一票', tw: '12/4 截止 · My1Pick 每日免費一票', 'vi': 'Hết hạn 4/12 · mỗi ngày 1 phiếu miễn phí trên My1Pick', es: 'Cierra el 4/12 · un voto gratis al día en My1Pick', pt: 'Encerra em 4/12 · um voto grátis por dia no My1Pick', th: 'ปิด 4/12 · โหวตฟรีวันละ 1 ครั้งที่ My1Pick', id: 'Tutup 4/12 · satu vot gratis sehari di My1Pick' },
    url: 'https://fsn-app.my1pick.com/app/link'
  },
  {
    id: 'lck-awards-2026',
    date: '2026-12-16',
    kind: 'awards',
    title: { ko: '2026 LCK 어워드', en: '2026 LCK Awards', ja: '2026 LCKアワード', zh: '2026 LCK 颁奖礼', tw: '2026 LCK 頒獎禮', 'vi': 'Lễ trao giải LCK 2026', es: 'Premios LCK 2026', pt: 'Prêmios LCK 2026', th: 'รางวัล LCK 2026', id: 'LCK Awards 2026' },
    sub: {
      ko: '치지직 롤파크 · CHZZK·SOOP 생중계',
      en: 'CHZZK LoL Park, Seoul · live on CHZZK & SOOP',
      ja: 'CHZZK LoL Park・CHZZK/SOOP 生中継',
      zh: 'CHZZK LoL Park · CHZZK/SOOP 直播', tw: 'CHZZK LoL Park · CHZZK/SOOP 直播', 'vi': 'CHZZK LoL Park, Seoul · phát trực tiếp trên CHZZK & SOOP', es: 'CHZZK LoL Park, Seúl · en directo por CHZZK y SOOP', pt: 'CHZZK LoL Park, Seul · ao vivo na CHZZK e SOOP', th: 'CHZZK LoL Park โซล · ถ่ายทอดสดทาง CHZZK และ SOOP', id: 'CHZZK LoL Park, Seoul · live di CHZZK & SOOP' },
    note: {
      ko: '스매쉬 신인왕 · 김대호 감독상 · 카나비 1st · 딜라이트 2nd · 쇼메이커 3rd',
      en: 'Smash Rookie · Kim Dae-ho Coach · Kanavi 1st · Delight 2nd · ShowMaker 3rd',
      ja: 'Smash新人王・キム・デホ監督賞・Kanavi1st・Delight2nd・ShowMaker3rd',
      zh: 'Smash 最佳新人 · 金大浩 最佳教练 · Kanavi 一阵 · Delight 二阵 · ShowMaker 三阵', tw: 'Smash 最佳新人 · 金大浩 最佳教練 · Kanavi 一陣 · Delight 二陣 · ShowMaker 三陣', 'vi': 'Smash Tân binh · HLV Kim Dae-ho · Kanavi đội 1 · Delight đội 2 · ShowMaker đội 3', es: 'Smash novato · Kim Dae-ho entrenador · Kanavi 1.º · Delight 2.º · ShowMaker 3.º', pt: 'Smash novato · Kim Dae-ho técnico · Kanavi 1.º · Delight 2.º · ShowMaker 3.º', th: 'Smash รุกกี้ · คิมแดโฮ โค้ช · Kanavi ที่ 1 · Delight ที่ 2 · ShowMaker ที่ 3', id: 'Smash rookie · Kim Dae-ho pelatih · Kanavi ke-1 · Delight ke-2 · ShowMaker ke-3' },
    url: 'https://lolesports.com/ko-KR/news/2026-lck-awards-voting-method-and-criteria'
  },
  {
    id: 'lck-cup-2027',
    date: '2027-01-14',
    tentative: true,
    kind: 'season',
    title: { ko: '2027 LCK 컵', en: '2027 LCK Cup', ja: '2027 LCKカップ', zh: '2027 LCK 杯', tw: '2027 LCK 盃', 'vi': 'LCK Cup 2027', es: 'LCK Cup 2027', pt: 'LCK Cup 2027', th: 'LCK Cup 2027', id: 'LCK Cup 2027' },
    sub: {
      ko: '개막일 미발표 · 1월 중순 예상',
      en: 'Opening day not announced · mid-January',
      ja: '開幕日未発表・1月中旬の見込み',
      zh: '开幕日未公布 · 预计1月中旬', tw: '開幕日未公佈 · 預計1月中旬', 'vi': 'Chưa công bố ngày khai mạc · dự kiến giữa tháng 1', es: 'Inicio sin anunciar · mediados de enero', pt: 'Início não anunciado · meados de janeiro', th: 'ยังไม่ประกาศวันเปิด · กลางมกราคม', id: 'Hari pembuka belum diumumkan · pertengahan Januari' },
    note: {
      ko: '2026 시즌은 1월 14일 개막 · 확정되면 알려드려요',
      en: 'The 2026 season opened Jan 14 · updates when confirmed',
      ja: '2026シーズンは1月14日開幕・確定次第更新',
      zh: '2026 赛季 1月14日开幕 · 确定后更新', tw: '2026 賽季 1月14日開幕 · 確定後更新', 'vi': 'Mùa 2026 khai mạc ngày 14/1 · sẽ báo khi có xác nhận', es: 'La temporada 2026 abrió el 14 de enero · avisamos al confirmarse', pt: 'A temporada 2026 abriu em 14 de janeiro · avisamos quando confirmado', th: 'ฤดูกาล 2026 เปิด 14 มกราคม · จะแจ้งเมื่อยืนยัน', id: 'Musim 2026 dibuka 14 Januari · info menyusul saat pasti' },
    url: 'https://lolesports.com/ko-KR/schedule'
  }
];

/* 🗳️ 투표 모아보기 (2026-12-11 확인)
 *  - 2026 b.stage Awards with FLO 대상 본선: 12.11 10:00 ~ 12.20 23:59 · 광고 보고 투표권 받기(로그인 필요)
 *    → 순위·득표수는 /api/config 의 bstageVote(서버가 10분마다 b.stage+ 에서 자동 확인)로 그립니다.
 *  - 2026 b.stage Awards with FLO 대상 예선: 12.01 10:00 ~ 12.10 23:59 (마감 · 지난 기록으로 남김)
 *  - 하이원 e스포츠 대상 본선 팬 투표: 11.23 ~ 12.04 23:59 · 마이원픽 1일 1회 무료 투표
 *  - 2026 이스포츠 명예의 전당 헌액식 '스타즈' 팬 투표: 12.02 ~ 12.07 23:59 · 구글 폼 1인당 1회(최대 6명)
 *  - LCK 어워드 업비트 ALL-TIME HIGH 팀 상: 11.26 23:59 마감 (지난 투표는 앱이 '마감'으로 내려 보여줍니다)
 *  deadline 은 마감 시각까지 적어 두고, 앱이 지금 시각과 비교해 진행 중/마감을 스스로 나눕니다.
 *  pinned:true  → 진행 중 목록 맨 위에 고정 (새로 시작한 큰 투표)
 *  bstage:true  → 순위 바·광고 투표권 안내가 붙는 b.stage 카드로 그립니다.
 *  timed:true   → 기간을 '12.01 10:00 ~ 12.10 23:59'처럼 시각까지 표기합니다. */
const VOTES = [
  /* v3.67.54 — ① 최애돌셀럽 2026 Heart Choice Awards 대상 투표(하트픽 113 · 도란) · 2026-12-31 00:00 ~ 2027-01-13 23:30 KST · 서버 heartGrandVote */
{
    "id": "heart-choice-2026-grand",
    "start": "2026-12-31T00:00:00+09:00",
    "deadline": "2027-01-13T23:30:00+09:00",
    "heart": true,
    "live": "heartGrandVote",
    "pinned": true,
    "daily": 1,
    "timed": true,
    "dk": true,
    "event": {ko: "최애돌셀럽 · 2026 Heart Choice Awards", en: "MyLoveCeleb · 2026 Heart Choice Awards", ja: "MyLoveCeleb · 2026 Heart Choice Awards", zh: "MyLoveCeleb · 2026 Heart Choice Awards", tw: "MyLoveCeleb · 2026 Heart Choice Awards", "vi": "MyLoveCeleb · 2026 Heart Choice Awards", es: "MyLoveCeleb · 2026 Heart Choice Awards", pt: "MyLoveCeleb · 2026 Heart Choice Awards", th: "MyLoveCeleb · 2026 Heart Choice Awards", id: "MyLoveCeleb · 2026 Heart Choice Awards"},
    "title": {ko: "대상 투표", en: "Grand Prize vote", ja: "大賞投票", zh: "大奖投票", tw: "大獎投票", "vi": "Bình chọn Grand Prize", es: "Votación del Gran Premio", pt: "Votação do Grande Prêmio", th: "โหวตรางวัลใหญ่", id: "Voting Grand Prize"},
    "popTitle": {ko: "대상 투표", en: "Grand Prize vote", ja: "大賞投票", zh: "大奖投票", tw: "大獎投票", "vi": "Bình chọn Grand Prize", es: "Votación del Gran Premio", pt: "Votação do Grande Prêmio", th: "โหวตรางวัลใหญ่", id: "Voting Grand Prize"},
    "calLabel": {ko: "최애돌셀럽 대상 마감 · 도란", en: "MyLoveCeleb Grand Prize ends · Doran", ja: "MyLoveCeleb 大賞 締切 · Doran", zh: "MyLoveCeleb 大奖截止 · Doran", tw: "MyLoveCeleb 大獎截止 · Doran", "vi": "Hết hạn Grand Prize MyLoveCeleb · Doran", es: "Cierra el Gran Premio MyLoveCeleb · Doran", pt: "Encerra o Grande Prêmio MyLoveCeleb · Doran", th: "ปิดโหวตรางวัลใหญ่ MyLoveCeleb · Doran", id: "Penutupan Grand Prize MyLoveCeleb · Doran"},
    "short": {ko: "최애돌셀럽 대상 투표", en: "MyLoveCeleb Grand Prize", ja: "MyLoveCeleb 大賞投票", zh: "MyLoveCeleb 大奖投票", tw: "MyLoveCeleb 大獎投票", "vi": "Grand Prize MyLoveCeleb", es: "Gran Premio MyLoveCeleb", pt: "Grande Prêmio MyLoveCeleb", th: "รางวัลใหญ่ MyLoveCeleb", id: "Grand Prize MyLoveCeleb"},
    "calTitle": {ko: "최애돌셀럽 대상 투표 마감 · 도란", en: "MyLoveCeleb Grand Prize vote closes · Doran", ja: "MyLoveCeleb 大賞投票 締切 · Doran", zh: "MyLoveCeleb 大奖投票截止 · Doran", tw: "MyLoveCeleb 大獎投票截止 · Doran", "vi": "Hết hạn bình chọn Grand Prize MyLoveCeleb · Doran", es: "Cierra la votación del Gran Premio MyLoveCeleb · Doran", pt: "Encerra a votação do Grande Prêmio MyLoveCeleb · Doran", th: "ปิดโหวตรางวัลใหญ่ MyLoveCeleb · Doran", id: "Penutupan voting Grand Prize MyLoveCeleb · Doran"},
    "calSub": {ko: "2026 Heart Choice Awards · 23:30까지", en: "2026 Heart Choice Awards · until 23:30", ja: "2026 Heart Choice Awards · 23:30まで", zh: "2026 Heart Choice Awards · 至 23:30", tw: "2026 Heart Choice Awards · 至 23:30", "vi": "2026 Heart Choice Awards · đến 23:30", es: "2026 Heart Choice Awards · hasta las 23:30", pt: "2026 Heart Choice Awards · até 23:30", th: "2026 Heart Choice Awards · ถึง 23:30", id: "2026 Heart Choice Awards · sampai 23:30"},
    "candidate": {ko: "도란 (최현준)", en: "Doran (Choi Hyeon-jun)", ja: "Doran（チェ・ヒョンジュン）", zh: "Doran（崔玄准）", tw: "Doran（崔玄準）", "vi": "Doran (Choi Hyeon-jun)", es: "Doran (Choi Hyeon-jun)", pt: "Doran (Choi Hyeon-jun)", th: "Doran (Choi Hyeon-jun)", id: "Doran (Choi Hyeon-jun)"},
    "candidateNote": {ko: "대상 후보 12인 · 올해의 엔터·스포츠 2위", en: "12 Grand Prize finalists · Entertainer & Sports runner-up", ja: "大賞候補12人・今年のエンタメ・スポーツ2位", zh: "大奖候选12人 · 年度娱乐·体育第2名", tw: "大獎候選12人 · 年度娛樂·體育第2名", "vi": "12 ứng viên Grand Prize · á quân Giải trí & Thể thao", es: "12 finalistas del Gran Premio · subcampeón de Entretenimiento y Deportes", pt: "12 finalistas do Grande Prêmio · vice-campeão de Entretenimento e Esportes", th: "12 ผู้เข้าชิงรางวัลใหญ่ · รองแชมป์บันเทิงและกีฬา", id: "12 finalis Grand Prize · runner-up Hiburan & Olahraga"},
    "method": {ko: "하트 보내기 (하트픽)", en: "Send hearts (Heart Pick)", ja: "ハートを送る（ハートピック）", zh: "送心（爱心精选）", tw: "送心（愛心精選）", "vi": "Gửi tim (Heart Pick)", es: "Envía corazones (Heart Pick)", pt: "Envie corações (Heart Pick)", th: "ส่งหัวใจ (Heart Pick)", id: "Kirim hati (Heart Pick)"},
    "rule": {ko: "매일 00:00~23:30 · 로그인 후 참여", en: "Daily 00:00–23:30 · log in to vote", ja: "毎日 00:00〜23:30・ログインして参加", zh: "每天 00:00~23:30 · 登录后参与", tw: "每天 00:00~23:30 · 登入後參加", "vi": "Hằng ngày 00:00–23:30 · đăng nhập để bình chọn", es: "Todos los días 00:00–23:30 · inicia sesión para votar", pt: "Todos os dias 00:00–23:30 · entre para votar", th: "ทุกวัน 00:00–23:30 · ล็อกอินแล้วร่วมโหวต", id: "Setiap hari 00:00–23:30 · masuk untuk voting"},
    "dest": {ko: "myloveactor.com · 새 창에서 열려요", en: "myloveactor.com · opens in a new window", ja: "myloveactor.com · 新しいウィンドウで開きます", zh: "myloveactor.com · 将在新窗口打开", tw: "myloveactor.com · 將在新視窗開啟", "vi": "myloveactor.com · mở trong cửa sổ mới", es: "myloveactor.com · se abre en una ventana nueva", pt: "myloveactor.com · abre em nova janela", th: "myloveactor.com · เปิดในหน้าต่างใหม่", id: "myloveactor.com · terbuka di jendela baru"},
    "cands": [
      {
        "key": "doran",
        "name": {ko: "도란", en: "Doran", ja: "Doran", zh: "Doran", tw: "Doran", "vi": "Doran", es: "Doran", pt: "Doran", th: "Doran", id: "Doran"},
        "color": "#F6C544",
        "rank": 5,
        "pct": 6.4,
        "votes": 2482573
      }
    ],
    "totalVotes": 39094349,
    "topVotes": 18350328,
    "secondVotes": 7740238,
    "updatedAt": "01.02 05:25",
    "url": "https://www.myloveactor.com/heartpick/113"
  },
  /* v3.67.54 — ② b.stage+ b+PICK [내 최애를 소개합니다] 막내편(스매쉬 1위) · 2026-12-31 10:00 ~ 2027-01-13 23:55 KST · 서버 bstageMengnaeVote */
{
    "id": "bstage-mengnae-smash-2027",
    "start": "2026-12-31T10:00:00+09:00",
    "deadline": "2027-01-13T23:55:00+09:00",
    "bstage": true,
    "live": "bstageMengnaeVote",
    "fallback": { rank: 1, pct: 49.5, votes: 1540, totalVotes: 3114, updatedAt: "01.02 05:20" },
    "timed": true,
    "dk": true,
    "event": {ko: "b.stage+ · b+PICK", en: "b.stage+ · b+PICK", ja: "b.stage+ · b+PICK", zh: "b.stage+ · b+PICK", tw: "b.stage+ · b+PICK", "vi": "b.stage+ · b+PICK", es: "b.stage+ · b+PICK", pt: "b.stage+ · b+PICK", th: "b.stage+ · b+PICK", id: "b.stage+ · b+PICK"},
    "title": {ko: "[내 최애를 소개합니다] 막내편", en: "[Introduce My Bias] Youngest edition", ja: "【推しを紹介します】末っ子編", zh: "【介绍我的本命】老幺篇", tw: "【介紹我的本命】老么篇", "vi": "[Giới thiệu thần tượng của tôi] Phiên bản em út", es: "[Presenta a tu bias] Edición maknae", pt: "[Apresente seu bias] Edição maknae", th: "[แนะนำคนโปรดของฉัน] ฉบับน้องเล็ก", id: "[Kenalkan Bias-ku] Edisi si bungsu"},
    "calLabel": {ko: "b+PICK 막내편 마감 · 스매쉬", en: "b+PICK Youngest ends · Smash", ja: "b+PICK 末っ子編 締切 · Smash", zh: "b+PICK 老幺篇截止 · Smash", tw: "b+PICK 老么篇截止 · Smash", "vi": "Hết hạn b+PICK Em út · Smash", es: "Cierra b+PICK Maknae · Smash", pt: "Encerra b+PICK Maknae · Smash", th: "ปิดโหวต b+PICK น้องเล็ก · Smash", id: "Penutupan b+PICK Si Bungsu · Smash"},
    "short": {ko: "b+PICK 막내편 · 스매쉬", en: "b+PICK Youngest · Smash", ja: "b+PICK 末っ子編 · Smash", zh: "b+PICK 老幺篇 · Smash", tw: "b+PICK 老么篇 · Smash", "vi": "b+PICK Em út · Smash", es: "b+PICK Maknae · Smash", pt: "b+PICK Maknae · Smash", th: "b+PICK น้องเล็ก · Smash", id: "b+PICK Si Bungsu · Smash"},
    "calTitle": {ko: "b+PICK 막내편 마감 · 스매쉬", en: "b+PICK Youngest vote closes · Smash", ja: "b+PICK 末っ子編 締切 · Smash", zh: "b+PICK 老幺篇投票截止 · Smash", tw: "b+PICK 老么篇投票截止 · Smash", "vi": "Hết hạn bình chọn b+PICK Em út · Smash", es: "Cierra la votación b+PICK Maknae · Smash", pt: "Encerra a votação b+PICK Maknae · Smash", th: "ปิดโหวต b+PICK น้องเล็ก · Smash", id: "Penutupan voting b+PICK Si Bungsu · Smash"},
    "calSub": {ko: "b.stage+ b+PICK · 23:55까지", en: "b.stage+ b+PICK · until 23:55", ja: "b.stage+ b+PICK · 23:55まで", zh: "b.stage+ b+PICK · 至 23:55", tw: "b.stage+ b+PICK · 至 23:55", "vi": "b.stage+ b+PICK · đến 23:55", es: "b.stage+ b+PICK · hasta las 23:55", pt: "b.stage+ b+PICK · até 23:55", th: "b.stage+ b+PICK · ถึง 23:55", id: "b.stage+ b+PICK · sampai 23:55"},
    "candidate": {ko: "스매쉬 (신금재)", en: "Smash (Shin Geum-jae)", ja: "Smash（シン・クムジェ）", zh: "Smash（申锦财）", tw: "Smash（申錦財）", "vi": "Smash (Shin Geum-jae)", es: "Smash (Shin Geum-jae)", pt: "Smash (Shin Geum-jae)", th: "Smash (Shin Geum-jae)", id: "Smash (Shin Geum-jae)"},
    "candidateNote": {ko: "1위 · 후보 13명", en: "1st · 13 candidates", ja: "1位・候補13人", zh: "第1名 · 候选13人", tw: "第1名 · 候選13人", "vi": "Hạng 1 · 13 ứng viên", es: "1.º · 13 candidatos", pt: "1.º · 13 candidatos", th: "อันดับ 1 · 13 ผู้เข้าชิง", id: "Peringkat 1 · 13 kandidat"},
    "method": {ko: "매일 투표권 받아 투표", en: "Get ballots daily and vote", ja: "毎日投票券を獲得して投票", zh: "每天领取投票券投票", tw: "每天領取投票券投票", "vi": "Nhận phiếu mỗi ngày để bình chọn", es: "Consigue votos cada día y vota", pt: "Pegue votos diários e vote", th: "รับสิทธิ์โหวตทุกวันแล้วโหวต", id: "Dapatkan suara harian lalu voting"},
    "rule": {ko: "b.stage+ 로그인 필요", en: "b.stage+ login required", ja: "b.stage+ ログインが必要", zh: "需要 b.stage+ 登录", tw: "需要 b.stage+ 登入", "vi": "Cần đăng nhập b.stage+", es: "requiere iniciar sesión en b.stage+", pt: "requer login no b.stage+", th: "ต้องล็อกอิน b.stage+", id: "perlu masuk b.stage+"},
    "lastHourSub": {ko: "마감까지 1시간! 스매쉬 막내편 투표, 지금 함께해 주세요 🗳️", en: "1 hour left! Vote for Smash in the Youngest edition now 🗳️", ja: "締切まで1時間！Smash 末っ子編投票、今すぐ一緒に 🗳️", zh: "距截止还有1小时！为 Smash 老幺篇投票，现在一起吧 🗳️", tw: "距截止還有1小時！為 Smash 老么篇投票，現在一起吧 🗳️", "vi": "Còn 1 giờ! Bình chọn cho Smash phiên bản em út ngay 🗳️", es: "¡Queda 1 hora! Vota por Smash en la edición maknae ahora 🗳️", pt: "Falta 1 hora! Vote no Smash da edição maknae agora 🗳️", th: "เหลือ 1 ชั่วโมง! โหวตให้ Smash ฉบับน้องเล็กเลย 🗳️", id: "Sisa 1 jam! Vote Smash di edisi si bungsu sekarang 🗳️"},
    "url": "https://bstageplus.com/ranking/6b3491787895d86f04790d00"
  },
  /* v3.67.54 — ③ 최애돌셀럽 스포츠스타 실시간 랭킹(5인) · 매일 00:00~23:30 KST 자정 초기화(상시) · 서버 sportStarVote */
{
    "id": "myloveactor-sports-live",
    "start": "2026-01-01T00:00:00+09:00",
    "deadline": "2099-12-31T23:30:00+09:00",
    "recurring": true,
    "heart": true,
    "live": "sportStarVote",
    "daily": 1,
    "dk": true,
    "badge": {ko: "매일 23:30", en: "Daily 23:30", ja: "毎日23:30", zh: "每天23:30", tw: "每天23:30", "vi": "Hằng ngày 23:30", es: "Diario 23:30", pt: "Diário 23:30", th: "ทุกวัน 23:30", id: "Harian 23:30"},
    "periodText": {ko: "매일 00:00 ~ 23:30 (KST) · 자정 초기화", en: "Daily 00:00–23:30 (KST) · resets at midnight", ja: "毎日 00:00〜23:30 (KST)・深夜0時にリセット", zh: "每天 00:00~23:30 (KST) · 午夜重置", tw: "每天 00:00~23:30 (KST) · 午夜重置", "vi": "Hằng ngày 00:00–23:30 (KST) · làm mới lúc nửa đêm", es: "Todos los días 00:00–23:30 (KST) · se reinicia a medianoche", pt: "Todos os dias 00:00–23:30 (KST) · reinicia à meia-noite", th: "ทุกวัน 00:00–23:30 (KST) · รีเซ็ตเที่ยงคืน", id: "Setiap hari 00:00–23:30 (KST) · direset tengah malam"},
    "event": {ko: "최애돌셀럽 · 스포츠스타 실시간 랭킹", en: "MyLoveCeleb · Sports Star live ranking", ja: "MyLoveCeleb・スポーツスター リアルタイムランキング", zh: "MyLoveCeleb · 体育明星实时排名", tw: "MyLoveCeleb · 體育明星即時排名", "vi": "MyLoveCeleb · Bảng xếp hạng trực tiếp Ngôi sao Thể thao", es: "MyLoveCeleb · Ranking en vivo de Estrellas del Deporte", pt: "MyLoveCeleb · Ranking ao vivo de Estrelas do Esporte", th: "MyLoveCeleb · อันดับดาวกีฬาแบบเรียลไทม์", id: "MyLoveCeleb · Peringkat langsung Bintang Olahraga"},
    "title": {ko: "스포츠스타 실시간 투표", en: "Sports Star live vote", ja: "スポーツスター リアルタイム投票", zh: "体育明星实时投票", tw: "體育明星即時投票", "vi": "Bình chọn trực tiếp Ngôi sao Thể thao", es: "Votación en vivo Estrellas del Deporte", pt: "Votação ao vivo Estrelas do Esporte", th: "โหวตสดดาวกีฬา", id: "Voting langsung Bintang Olahraga"},
    "popTitle": {ko: "스포츠스타 실시간 투표", en: "Sports Star live vote", ja: "スポーツスター リアルタイム投票", zh: "体育明星实时投票", tw: "體育明星即時投票", "vi": "Bình chọn trực tiếp Ngôi sao Thể thao", es: "Votación en vivo Estrellas del Deporte", pt: "Votação ao vivo Estrelas do Esporte", th: "โหวตสดดาวกีฬา", id: "Voting langsung Bintang Olahraga"},
    "calLabel": {ko: "최애돌셀럽 스포츠스타 실시간", en: "MyLoveCeleb Sports Star live", ja: "MyLoveCeleb スポーツスター リアルタイム", zh: "MyLoveCeleb 体育明星实时", tw: "MyLoveCeleb 體育明星即時", "vi": "MyLoveCeleb Ngôi sao Thể thao trực tiếp", es: "MyLoveCeleb Estrellas del Deporte en vivo", pt: "MyLoveCeleb Estrelas do Esporte ao vivo", th: "MyLoveCeleb ดาวกีฬาเรียลไทม์", id: "MyLoveCeleb Bintang Olahraga langsung"},
    "short": {ko: "최애돌셀럽 스포츠스타", en: "MyLoveCeleb Sports Star", ja: "MyLoveCeleb スポーツスター", zh: "MyLoveCeleb 体育明星", tw: "MyLoveCeleb 體育明星", "vi": "MyLoveCeleb Ngôi sao Thể thao", es: "MyLoveCeleb Estrellas del Deporte", pt: "MyLoveCeleb Estrelas do Esporte", th: "MyLoveCeleb ดาวกีฬา", id: "MyLoveCeleb Bintang Olahraga"},
    "calTitle": {ko: "최애돌셀럽 스포츠스타 실시간 랭킹 · 5인", en: "MyLoveCeleb Sports Star live ranking · 5 players", ja: "MyLoveCeleb スポーツスター リアルタイムランキング・5人", zh: "MyLoveCeleb 体育明星实时排名 · 5人", tw: "MyLoveCeleb 體育明星即時排名 · 5人", "vi": "Bảng xếp hạng trực tiếp Ngôi sao Thể thao MyLoveCeleb · 5 người", es: "Ranking en vivo Estrellas del Deporte MyLoveCeleb · 5 jugadores", pt: "Ranking ao vivo Estrelas do Esporte MyLoveCeleb · 5 jogadores", th: "อันดับดาวกีฬา MyLoveCeleb แบบเรียลไทม์ · 5 คน", id: "Peringkat langsung Bintang Olahraga MyLoveCeleb · 5 pemain"},
    "calSub": {ko: "스포츠스타 차트 · 매일 23:30 마감", en: "Sports Star chart · daily until 23:30", ja: "スポーツスター チャート・毎日23:30まで", zh: "体育明星榜单 · 每天 23:30 截止", tw: "體育明星榜單 · 每天 23:30 截止", "vi": "Bảng Ngôi sao Thể thao · hằng ngày đến 23:30", es: "Ranking Estrellas del Deporte · todos los días hasta las 23:30", pt: "Ranking Estrelas do Esporte · todos os dias até 23:30", th: "อันดับดาวกีฬา · ทุกวันถึง 23:30", id: "Peringkat Bintang Olahraga · setiap hari sampai 23:30"},
    "candidate": {ko: "도란 · 카나비 · 딜라이트 · 쇼메이커 · 스매쉬", en: "Doran · Kanavi · Delight · ShowMaker · Smash", ja: "Doran・Kanavi・Delight・ShowMaker・Smash", zh: "Doran · Kanavi · Delight · ShowMaker · Smash", tw: "Doran · Kanavi · Delight · ShowMaker · Smash", "vi": "Doran · Kanavi · Delight · ShowMaker · Smash", es: "Doran · Kanavi · Delight · ShowMaker · Smash", pt: "Doran · Kanavi · Delight · ShowMaker · Smash", th: "Doran · Kanavi · Delight · ShowMaker · Smash", id: "Doran · Kanavi · Delight · ShowMaker · Smash"},
    "candidateNote": {ko: "매일 자정 초기화 · 오늘의 순위", en: "Resets at midnight · today’s ranking", ja: "毎日0時にリセット・今日の順位", zh: "每天午夜重置 · 今日排名", tw: "每天午夜重置 · 今日排名", "vi": "Làm mới lúc nửa đêm · thứ hạng hôm nay", es: "Se reinicia a medianoche · ranking de hoy", pt: "Reinicia à meia-noite · ranking de hoje", th: "รีเซ็ตเที่ยงคืน · อันดับวันนี้", id: "Direset tengah malam · peringkat hari ini"},
    "method": {ko: "매일 무료 투표", en: "Free vote every day", ja: "毎日無料投票", zh: "每天免费投票", tw: "每天免費投票", "vi": "Bình chọn miễn phí mỗi ngày", es: "Voto gratis cada día", pt: "Voto grátis por dia", th: "โหวตฟรีทุกวัน", id: "Suara gratis setiap hari"},
    "rule": {ko: "참여 앱 로그인 후 투표", en: "Log in to the app to vote", ja: "アプリにログインして投票", zh: "登录应用后投票", tw: "登入應用程式後投票", "vi": "Đăng nhập ứng dụng để bình chọn", es: "Inicia sesión en la app para votar", pt: "Entre no app para votar", th: "ล็อกอินแอปแล้วโหวต", id: "Masuk ke aplikasi untuk voting"},
    "dest": {ko: "myloveactor.com · 새 창에서 열려요", en: "myloveactor.com · opens in a new window", ja: "myloveactor.com · 新しいウィンドウで開きます", zh: "myloveactor.com · 将在新窗口打开", tw: "myloveactor.com · 將在新視窗開啟", "vi": "myloveactor.com · mở trong cửa sổ mới", es: "myloveactor.com · se abre en una ventana nueva", pt: "myloveactor.com · abre em nova janela", th: "myloveactor.com · เปิดในหน้าต่างใหม่", id: "myloveactor.com · terbuka di jendela baru"},
    "cands": [
      {
        "key": "doran",
        "name": {ko: "도란", en: "Doran", ja: "Doran", zh: "Doran", tw: "Doran", "vi": "Doran", es: "Doran", pt: "Doran", th: "Doran", id: "Doran"},
        "color": "#F6C544",
        "rank": 2,
        "pct": 4.1,
        "votes": 39918
      },
      {
        "key": "kanavi",
        "name": {ko: "카나비", en: "Kanavi", ja: "Kanavi", zh: "Kanavi", tw: "Kanavi", "vi": "Kanavi", es: "Kanavi", pt: "Kanavi", th: "Kanavi", id: "Kanavi"},
        "color": "#58ABF7",
        "rank": 20,
        "pct": 0,
        "votes": 0
      },
      {
        "key": "delight",
        "name": {ko: "딜라이트", en: "Delight", ja: "Delight", zh: "Delight", tw: "Delight", "vi": "Delight", es: "Delight", pt: "Delight", th: "Delight", id: "Delight"},
        "color": "#FF8FBA",
        "rank": 21,
        "pct": 0,
        "votes": 0
      },
      {
        "key": "showmaker",
        "name": {ko: "쇼메이커", en: "ShowMaker", ja: "ShowMaker", zh: "ShowMaker", tw: "ShowMaker", "vi": "ShowMaker", es: "ShowMaker", pt: "ShowMaker", th: "ShowMaker", id: "ShowMaker"},
        "color": "#88DBE1",
        "rank": 23,
        "pct": 0,
        "votes": 0
      },
      {
        "key": "smash",
        "name": {ko: "스매쉬", en: "Smash", ja: "Smash", zh: "Smash", tw: "Smash", "vi": "Smash", es: "Smash", pt: "Smash", th: "Smash", id: "Smash"},
        "color": "#B18CFF",
        "rank": 24,
        "pct": 0,
        "votes": 0
      }
    ],
    "totalVotes": 968800,
    "topVotes": 895961,
    "secondVotes": 39918,
    "updatedAt": "01.02 05:25",
    "url": "https://www.myloveactor.com/?locale=ko"
  },
  {
    id: 'bstage-doran-2026-final',
    start: '2026-12-11T10:00:00+09:00',
    deadline: '2026-12-20T23:59:00+09:00',
    /* 2026-12-11 10:00 개시한 b.stage Awards 대상 본선(결선) · 후보 12인.
     * 마감이 가장 늦어 목록에서는 뒤에 서지만, 진행 중인 b.stage 투표는 이 카드 하나뿐이라
     * 홈·진입 팝업의 순위 바 카드로 그대로 그려집니다. */
    bstage: true,
    timed: true,
    dk: true,
    event: {
      ko: '2026 b.stage Awards with FLO',
      en: '2026 b.stage Awards with FLO',
      ja: '2026 b.stage Awards with FLO',
      zh: '2026 b.stage Awards with FLO', tw: '2026 b.stage Awards with FLO', 'vi': '2026 b.stage Awards with FLO',
      es: '2026 b.stage Awards with FLO', pt: '2026 b.stage Awards with FLO', th: '2026 b.stage Awards with FLO', id: '2026 b.stage Awards with FLO'},
    title: {
      ko: '대상 본선 투표',
      en: 'Grand Prize final vote',
      ja: '大賞 本戦投票',
      zh: '大奖 决赛投票', tw: '大獎 決賽投票', 'vi': 'Bình chọn chung kết Grand Prize',
      es: 'Votación final del Gran Premio', pt: 'Votação final do Grande Prêmio', th: 'โหวตรอบชิง Grand Prize', id: 'Voting final Grand Prize'},
    /* 2026-12-16 수아 님 확정 — 예선 1등 감사 인사 사진이 들어간 '진행 중인 투표' 진입 팝업
     *  (popTitle: 진입 팝업에서만 쓰는 제목 · popPhoto: 팝업 카드의 사진) */
    popTitle: {
      ko: '대상 본선 투표 · 예선 1등 감사 인사',
      en: 'Grand Prize final vote · 1st-place thank-you',
      ja: '大賞 本戦投票 · 予選1位 お礼のあいさつ',
      zh: '大奖 决赛投票 · 预选第1名 感谢问候', tw: '大獎 決賽投票 · 預選第1名 感謝問候',
      vi: 'Bình chọn chung kết Grand Prize · Lời cảm ơn hạng 1 vòng loại',
      es: 'Votación final del Gran Premio · Agradecimiento por el 1.er puesto',
      pt: 'Votação final do Grande Prêmio · Agradecimento pelo 1.º lugar',
      th: 'โหวตรอบชิง Grand Prize · คำขอบคุณอันดับ 1 รอบคัดเลือก',
      id: 'Voting final Grand Prize · Ucapan terima kasih juara 1 babak penyisihan'},
    popPhoto: 'assets/bstage-final-doran.jpg',
    calLabel: {
      ko: 'b.stage 대상 본선 마감 · 도란',
      en: 'b.stage Grand Prize final ends · Doran',
      ja: 'b.stage 大賞 本戦 締切 · Doran',
      zh: 'b.stage 大奖决赛截止 · Doran', tw: 'b.stage 大獎決賽截止 · Doran', vi: 'Hết hạn chung kết b.stage · Doran',
      es: 'Cierra la final de b.stage · Doran', pt: 'Encerra a final do b.stage · Doran', th: 'ปิดโหวตรอบชิง b.stage · Doran', id: 'Penutupan final b.stage · Doran'},
    short: {
      ko: 'b.stage 대상 본선',
      en: 'b.stage Grand Prize final',
      ja: 'b.stage 大賞 本戦',
      zh: 'b.stage 大奖决赛', tw: 'b.stage 大獎決賽', vi: 'Chung kết b.stage',
      es: 'Final b.stage', pt: 'Final b.stage', th: 'รอบชิง b.stage', id: 'Final b.stage'},
    calTitle: {
      ko: 'b.stage 대상 본선 마감 · 도란',
      en: 'b.stage Grand Prize final closes · Doran',
      ja: 'b.stage 大賞 本戦 締切 · Doran',
      zh: 'b.stage 大奖决赛截止 · Doran', tw: 'b.stage 大獎決賽截止 · Doran', vi: 'Hết hạn chung kết b.stage · Doran',
      es: 'La final de b.stage cierra · Doran', pt: 'A final do b.stage encerra · Doran', th: 'b.stage รอบชิงปิด · Doran', id: 'b.stage final ditutup · Doran'},
    calSub: {
      ko: '2026 b.stage Awards with FLO · 23:59까지',
      en: '2026 b.stage Awards with FLO · until 23:59',
      ja: '2026 b.stage Awards with FLO · 23:59まで',
      zh: '2026 b.stage Awards with FLO · 至 23:59', tw: '2026 b.stage Awards with FLO · 至 23:59', vi: '2026 b.stage Awards with FLO · đến 23:59',
      es: '2026 b.stage Awards with FLO · hasta las 23:59', pt: '2026 b.stage Awards with FLO · até 23:59', th: '2026 b.stage Awards with FLO · ถึง 23:59', id: '2026 b.stage Awards with FLO · sampai 23:59'},
    candidate: {
      ko: '도란 (최현준)',
      en: 'Doran (Choi Hyeon-jun)',
      ja: 'Doran（チェ・ヒョンジュン）',
      zh: 'Doran（崔玄准）', tw: 'Doran（崔玄準）', 'vi': 'Doran (Choi Hyeon-jun)',
      es: 'Doran (Choi Hyeon-jun)', pt: 'Doran (Choi Hyeon-jun)', th: 'Doran (Choi Hyeon-jun)', id: 'Doran (Choi Hyeon-jun)'},
    candidateNote: {
      ko: '대상 부문',
      en: 'Grand Prize',
      ja: '大賞部門',
      zh: '大奖 部门', tw: '大獎 部門', 'vi': 'Hạng mục Grand Prize',
      es: 'Gran Premio', pt: 'Grande Prêmio', th: 'Grand Prize', id: 'Grand Prize'},
    method: {
      ko: '광고 보고 투표권 받기',
      en: 'Watch an ad for a vote',
      ja: '広告を見て投票券をもらう',
      zh: '看广告领取投票券', tw: '看廣告領取投票券', 'vi': 'Xem quảng cáo nhận phiếu',
      es: 'Mira un anuncio y gana un voto', pt: 'Assista a um anúncio e ganhe um voto', th: 'ดูโฆษณารับสิทธิ์โหวต', id: 'Tonton iklan dapat suara'},
    rule: {
      ko: 'b.stage+ 로그인 필요',
      en: 'b.stage+ login required',
      ja: 'b.stage+ ログインが必要',
      zh: '需要 b.stage+ 登录', tw: '需要 b.stage+ 登入', 'vi': 'Cần đăng nhập b.stage+',
      es: 'requiere iniciar sesión en b.stage+', pt: 'requer login no b.stage+', th: 'ต้องล็อกอิน b.stage+', id: 'perlu masuk b.stage+'},
    url: 'https://bstageplus.com/ranking/6b1ac05787fdb52864f0147f'
  },
  /* 🗳️ v3.67.32 — 최애돌셀럽 2026 Heart Choice Awards · 올해의 엔터·스포츠
   *  b.stage 본선 마감(12.20 23:59) 직후 12.21 00:00 자동 노출 ~ 12.24 23:59
   *  도란 · 스매시 2인 동시 후보 · 매일 무료 2표 · TOP 2 대상 진출
   *  순위·득표수는 서버가 10분마다 themepick/212 에서 읽어 /api/config 의 heartChoiceVote 로 내려줍니다.
   *  (아래 순위·득표수는 서버 응답이 없을 때 보여 줄 마지막 확인 예시값입니다) */
  {
    id: 'heart-choice-2026',
    start: '2026-12-21T00:00:00+09:00',
    deadline: '2026-12-24T23:59:59+09:00',
    heart: true,
    pinned: true,
    daily: 2,
    timed: true,
    dk: true,
    event: {
      ko: '최애돌셀럽 · 2026 Heart Choice Awards',
      en: 'MyLoveCeleb · 2026 Heart Choice Awards',
      ja: 'MyLoveCeleb · 2026 Heart Choice Awards',
      zh: 'MyLoveCeleb · 2026 Heart Choice Awards', tw: 'MyLoveCeleb · 2026 Heart Choice Awards',
      vi: 'MyLoveCeleb · 2026 Heart Choice Awards',
      es: 'MyLoveCeleb · 2026 Heart Choice Awards', pt: 'MyLoveCeleb · 2026 Heart Choice Awards',
      th: 'MyLoveCeleb · 2026 Heart Choice Awards', id: 'MyLoveCeleb · 2026 Heart Choice Awards'},
    title: {
      ko: '올해의 엔터·스포츠 투표',
      en: 'Entertainer & Sports Star of the Year vote',
      ja: '今年のエンタメ・スポーツ投票',
      zh: '年度娱乐·体育明星投票', tw: '年度娛樂·體育明星投票',
      vi: 'Bình chọn Ngôi sao Giải trí & Thể thao của năm',
      es: 'Votación Estrella del Entretenimiento y el Deporte del Año',
      pt: 'Votação Estrela do Entretenimento e do Esporte do Ano',
      th: 'โหวตดาราบันเทิงและนักกีฬาแห่งปี',
      id: 'Voting Bintang Hiburan & Olahraga Tahun Ini'},
    popTitle: {
      ko: '올해의 엔터·스포츠 투표',
      en: 'Entertainer & Sports Star of the Year vote',
      ja: '今年のエンタメ・スポーツ投票',
      zh: '年度娱乐·体育明星投票', tw: '年度娛樂·體育明星投票',
      vi: 'Bình chọn Ngôi sao Giải trí & Thể thao của năm',
      es: 'Votación Estrella del Entretenimiento y el Deporte del Año',
      pt: 'Votação Estrela do Entretenimento e do Esporte do Ano',
      th: 'โหวตดาราบันเทิงและนักกีฬาแห่งปี',
      id: 'Voting Bintang Hiburan & Olahraga Tahun Ini'},
    calLabel: {
      ko: '최애돌셀럽 마감 · 도란·스매시',
      en: 'MyLoveCeleb vote ends · Doran·Smash',
      ja: 'MyLoveCeleb 締切 · Doran·Smash',
      zh: 'MyLoveCeleb 截止 · Doran·Smash', tw: 'MyLoveCeleb 截止 · Doran·Smash',
      vi: 'Hết hạn MyLoveCeleb · Doran·Smash',
      es: 'Cierra MyLoveCeleb · Doran·Smash', pt: 'Encerra MyLoveCeleb · Doran·Smash',
      th: 'ปิดโหวต MyLoveCeleb · Doran·Smash', id: 'Penutupan MyLoveCeleb · Doran·Smash'},
    short: {
      ko: '최애돌셀럽 Heart Choice',
      en: 'MyLoveCeleb Heart Choice',
      ja: 'MyLoveCeleb Heart Choice',
      zh: 'MyLoveCeleb Heart Choice', tw: 'MyLoveCeleb Heart Choice',
      vi: 'MyLoveCeleb Heart Choice',
      es: 'MyLoveCeleb Heart Choice', pt: 'MyLoveCeleb Heart Choice',
      th: 'MyLoveCeleb Heart Choice', id: 'MyLoveCeleb Heart Choice'},
    calTitle: {
      ko: '최애돌셀럽 올해의 엔터·스포츠 마감 · 도란·스매시',
      en: 'MyLoveCeleb Entertainer & Sports Star closes · Doran·Smash',
      ja: 'MyLoveCeleb 今年のエンタメ・スポーツ締切 · Doran·Smash',
      zh: 'MyLoveCeleb 年度娱乐·体育明星截止 · Doran·Smash', tw: 'MyLoveCeleb 年度娛樂·體育明星截止 · Doran·Smash',
      vi: 'Hết hạn MyLoveCeleb Ngôi sao Giải trí & Thể thao · Doran·Smash',
      es: 'Cierra MyLoveCeleb Estrella del Entretenimiento y el Deporte · Doran·Smash',
      pt: 'Encerra MyLoveCeleb Estrela do Entretenimento e do Esporte · Doran·Smash',
      th: 'ปิดโหวต MyLoveCeleb ดาราบันเทิงและนักกีฬาแห่งปี · Doran·Smash',
      id: 'Penutupan MyLoveCeleb Bintang Hiburan & Olahraga · Doran·Smash'},
    calSub: {
      ko: '2026 Heart Choice Awards · 23:59까지',
      en: '2026 Heart Choice Awards · until 23:59',
      ja: '2026 Heart Choice Awards · 23:59まで',
      zh: '2026 Heart Choice Awards · 至 23:59', tw: '2026 Heart Choice Awards · 至 23:59',
      vi: '2026 Heart Choice Awards · đến 23:59',
      es: '2026 Heart Choice Awards · hasta las 23:59', pt: '2026 Heart Choice Awards · até 23:59',
      th: '2026 Heart Choice Awards · ถึง 23:59', id: '2026 Heart Choice Awards · sampai 23:59'},
    candidate: {
      ko: '도란 · 스매시',
      en: 'Doran · Smash',
      ja: 'Doran · Smash',
      zh: 'Doran · Smash', tw: 'Doran · Smash',
      vi: 'Doran · Smash',
      es: 'Doran · Smash', pt: 'Doran · Smash',
      th: 'Doran · Smash', id: 'Doran · Smash'},
    candidateNote: {
      ko: '동시 후보 · TOP 2 대상 진출',
      en: '2 candidates · Top 2 to Grand Prize',
      ja: '2人同時候補 · TOP 2 大賞進出',
      zh: '同时入围 · TOP 2 晋级大奖', tw: '同時入圍 · TOP 2 晉級大獎',
      vi: 'Đồng thời đề cử · TOP 2 vào Grand Prize',
      es: '2 candidatos · Top 2 al Gran Premio',
      pt: '2 candidatos · Top 2 ao Grande Prêmio',
      th: 'เข้าชิงพร้อมกัน · TOP 2 เข้าชิงรางวัลใหญ่',
      id: 'Dua kandidat · Top 2 ke Grand Prize'},
    cands: [
      { key: 'doran', name: { ko: '도란', en: 'Doran', ja: 'Doran', zh: 'Doran', tw: 'Doran', vi: 'Doran', es: 'Doran', pt: 'Doran', th: 'Doran', id: 'Doran' },
        color: '#F6C544', rank: 2, pct: 14.8, votes: 7180 },
      { key: 'smash', name: { ko: '스매시', en: 'Smash', ja: 'Smash', zh: 'Smash', tw: 'Smash', vi: 'Smash', es: 'Smash', pt: 'Smash', th: 'Smash', id: 'Smash' },
        color: '#B18CFF', rank: 8, pct: 5.1, votes: 2470 }
    ],
    totalVotes: 48514,
    topVotes: 10700,
    updatedAt: '12.21 00:14',
    method: {
      ko: '매일 무료 2표',
      en: '2 free votes every day',
      ja: '毎日無料2票',
      zh: '每天免费2票', tw: '每天免費2票',
      vi: '2 phiếu miễn phí mỗi ngày',
      es: '2 votos gratis cada día', pt: '2 votos grátis por dia',
      th: 'โหวตฟรีวันละ 2 คะแนน', id: '2 suara gratis setiap hari'},
    rule: {
      ko: '하루 총 2표 자유 배분 · 로그인 후 참여',
      en: 'Share 2 votes a day · log in to vote',
      ja: '1日合計2票を自由配分 · ログインして参加',
      zh: '每天共2票自由分配 · 登录后参与', tw: '每天共2票自由分配 · 登入後參加',
      vi: 'Chia 2 phiếu mỗi ngày · đăng nhập để bình chọn',
      es: 'Reparte 2 votos al día · inicia sesión para votar',
      pt: 'Distribua 2 votos por dia · entre para votar',
      th: 'แบ่ง 2 คะแนนต่อวันได้อิสระ · ล็อกอินแล้วร่วมโหวต',
      id: 'Bagi 2 suara per hari · masuk untuk voting'},
    dest: {
      ko: 'myloveactor.com · 새 창에서 열려요',
      en: 'myloveactor.com · opens in a new window',
      ja: 'myloveactor.com · 新しいウィンドウで開きます',
      zh: 'myloveactor.com · 将在新窗口打开', tw: 'myloveactor.com · 將在新視窗開啟',
      vi: 'myloveactor.com · mở trong cửa sổ mới',
      es: 'myloveactor.com · se abre en una ventana nueva', pt: 'myloveactor.com · abre em nova janela',
      th: 'myloveactor.com · เปิดในหน้าต่างใหม่', id: 'myloveactor.com · terbuka di jendela baru'},
    url: 'https://www.myloveactor.com/themepick/212?locale=ko'
  },
  {
    id: 'bstage-doran-2026',
    start: '2026-12-01T10:00:00+09:00',
    deadline: '2026-12-10T23:59:00+09:00',
    /* 2026-12-02 수아 님 결정: 투표 목록(진입 팝업·🗳️ 투표 탭)은 전체 마감이 급한 순으로.
     * b.stage 를 pinned 로 맨 위에 고정하지 않고 마감(12.10) 순서를 따릅니다.
     * 2026-12-11 본선 개시로 예선은 마감 기록으로만 남깁니다(순위 바 없음). */
    bstage: false,
    timed: true,
    dk: true,
    event: {
      ko: '2026 b.stage Awards with FLO',
      en: '2026 b.stage Awards with FLO',
      ja: '2026 b.stage Awards with FLO',
      zh: '2026 b.stage Awards with FLO', tw: '2026 b.stage Awards with FLO', 'vi': '2026 b.stage Awards with FLO',
      es: '2026 b.stage Awards with FLO', pt: '2026 b.stage Awards with FLO', th: '2026 b.stage Awards with FLO', id: '2026 b.stage Awards with FLO'},
    title: {
      ko: '대상 예선 투표',
      en: 'Grand Prize preliminary vote',
      ja: '大賞 予選投票',
      zh: '大奖 预选投票', tw: '大獎 預選投票', 'vi': 'Bình chọn sơ loại Grand Prize',
      es: 'Votación preliminar del Gran Premio', pt: 'Votação preliminar do Grande Prêmio', th: 'โหวตรอบคัดเลือก Grand Prize', id: 'Voting penyisihan Grand Prize'},
    calLabel: {
      ko: 'b.stage 대상 예선 마감 · 도란',
      en: 'b.stage Grand Prize vote ends · Doran',
      ja: 'b.stage 大賞 予選 締切 · Doran',
      zh: 'b.stage 大奖预选截止 · Doran', tw: 'b.stage 大獎預選截止 · Doran', vi: 'Hết hạn sơ loại b.stage · Doran',
      es: 'Cierra votación preliminar b.stage · Doran', pt: 'Encerra votação preliminar b.stage · Doran', th: 'ปิดโหวตรอบคัดเลือก b.stage · Doran', id: 'Penutupan voting penyisihan b.stage · Doran'},
    short: {
      ko: 'b.stage 대상 예선',
      en: 'b.stage Grand Prize vote',
      ja: 'b.stage 大賞 予選',
      zh: 'b.stage 大奖预选', tw: 'b.stage 大獎預選', vi: 'Sơ loại b.stage',
      es: 'Preliminar b.stage', pt: 'Preliminar b.stage', th: 'คัดเลือก b.stage', id: 'Penyisihan b.stage'},
    calTitle: {
      ko: 'b.stage 대상 예선 마감 · 도란',
      en: 'b.stage Grand Prize vote closes · Doran',
      ja: 'b.stage 大賞 予選 締切 · Doran',
      zh: 'b.stage 大奖预选截止 · Doran', tw: 'b.stage 大獎預選截止 · Doran', vi: 'Hết hạn sơ loại b.stage · Doran',
      es: 'b.stage preliminar cierra · Doran', pt: 'b.stage preliminar encerra · Doran', th: 'b.stage คัดเลือกปิด · Doran', id: 'b.stage penyisihan ditutup · Doran'},
    calSub: {
      ko: '2026 b.stage Awards with FLO · 23:59까지',
      en: '2026 b.stage Awards with FLO · until 23:59',
      ja: '2026 b.stage Awards with FLO · 23:59まで',
      zh: '2026 b.stage Awards with FLO · 至 23:59', tw: '2026 b.stage Awards with FLO · 至 23:59', vi: '2026 b.stage Awards with FLO · đến 23:59',
      es: '2026 b.stage Awards with FLO · hasta las 23:59', pt: '2026 b.stage Awards with FLO · até 23:59', th: '2026 b.stage Awards with FLO · ถึง 23:59', id: '2026 b.stage Awards with FLO · sampai 23:59'},
    candidate: {
      ko: '도란 (최현준)',
      en: 'Doran (Choi Hyeon-jun)',
      ja: 'Doran（チェ・ヒョンジュン）',
      zh: 'Doran（崔玄准）', tw: 'Doran（崔玄準）', 'vi': 'Doran (Choi Hyeon-jun)',
      es: 'Doran (Choi Hyeon-jun)', pt: 'Doran (Choi Hyeon-jun)', th: 'Doran (Choi Hyeon-jun)', id: 'Doran (Choi Hyeon-jun)'},
    candidateNote: {
      ko: '대상 부문',
      en: 'Grand Prize',
      ja: '大賞部門',
      zh: '大奖 部门', tw: '大獎 部門', 'vi': 'Hạng mục Grand Prize',
      es: 'Gran Premio', pt: 'Grande Prêmio', th: 'Grand Prize', id: 'Grand Prize'},
    method: {
      ko: '광고 보고 투표권 받기',
      en: 'Watch an ad for a vote',
      ja: '広告を見て投票券をもらう',
      zh: '看广告领取投票券', tw: '看廣告領取投票券', 'vi': 'Xem quảng cáo nhận phiếu',
      es: 'Mira un anuncio y gana un voto', pt: 'Assista a um anúncio e ganhe um voto', th: 'ดูโฆษณารับสิทธิ์โหวต', id: 'Tonton iklan dapat suara'},
    rule: {
      ko: 'b.stage+ 로그인 필요',
      en: 'b.stage+ login required',
      ja: 'b.stage+ ログインが必要',
      zh: '需要 b.stage+ 登录', tw: '需要 b.stage+ 登入', 'vi': 'Cần đăng nhập b.stage+',
      es: 'requiere iniciar sesión en b.stage+', pt: 'requer login no b.stage+', th: 'ต้องล็อกอิน b.stage+', id: 'perlu masuk b.stage+'},
    url: 'https://bstageplus.com/ranking/6b0d447514c83cebc6123169'
  },
  {
    id: 'hiwon-popularity-2026',
    start: '2026-11-23',
    deadline: '2026-12-04T23:59:00+09:00',
    event: {
      ko: '2026 하이원 e스포츠 대상',
      en: '2026 High1 Esports Awards',
      ja: '2026 High1 eスポーツ大賞',
      zh: '2026 High1 电竞大奖', tw: '2026 High1 電競大獎', 'vi': 'Giải thưởng Esports High1 2026',
      es: 'Premios Esports High1 2026', pt: 'Prêmios Esports High1 2026', th: 'รางวัลอีสปอร์ต High1 2026', id: 'Penghargaan Esports High1 2026'},
    dk: true,
    title: {
      ko: '인기상',
      en: 'Popularity Award',
      ja: '人気賞',
      zh: '人气奖', tw: '人氣獎', 'vi': 'Giải thưởng Yêu thích',
      es: 'Premio a la Popularidad', pt: 'Prêmio de Popularidade', th: 'รางวัลยอดนิยม', id: 'Penghargaan Popularitas'},
    calLabel: {
      ko: '하이원 인기상·신인상 마감',
      en: 'High1 Popularity & Rookie vote ends',
      ja: 'High1 人気賞・新人賞 締切',
      zh: 'High1 人气奖·新人奖截止', tw: 'High1 人氣獎·新人獎截止', vi: 'Hết hạn bình chọn High1',
      es: 'Cierra voto Popularidad y Novato High1', pt: 'Encerra voto Popularidade e Novato High1', th: 'ปิดโหวตยอดนิยม-ดาวรุ่ง High1', id: 'Penutupan voting Popularitas & Pendatang High1'},
    calTitle: {
      ko: '하이원 인기상·신인상 마감 · 쇼메이커·스매쉬',
      en: 'High1 Popularity & Rookie vote closes · ShowMaker·Smash',
      ja: 'High1 人気賞・新人賞 締切 · ShowMaker・Smash',
      zh: 'High1 人气奖·新人奖截止 · ShowMaker·Smash', tw: 'High1 人氣獎·新人獎截止 · ShowMaker·Smash', vi: 'Hết hạn bình chọn High1 · ShowMaker·Smash',
      es: 'Cierra voto High1 Popularidad y Novato · ShowMaker·Smash', pt: 'Encerra voto High1 Popularidade e Novato · ShowMaker·Smash', th: 'ปิดโหวต High1 ยอดนิยม-ดาวรุ่ง · ShowMaker·Smash', id: 'Penutupan voting High1 Popularitas & Pendatang · ShowMaker·Smash'},
    calSub: {
      ko: '2026 하이원 e스포츠 대상 · 23:59까지',
      en: '2026 High1 Esports Awards · until 23:59',
      ja: '2026 High1 eスポーツ大賞 · 23:59まで',
      zh: '2026 High1 电竞大奖 · 至 23:59', tw: '2026 High1 電競大獎 · 至 23:59', vi: 'Giải Esports High1 2026 · đến 23:59',
      es: 'Premios Esports High1 2026 · hasta las 23:59', pt: 'Prêmios Esports High1 2026 · até 23:59', th: 'รางวัลอีสปอร์ต High1 2026 · ถึง 23:59', id: 'Penghargaan Esports High1 2026 · sampai 23:59'},
    short: {
      ko: '하이원 인기상·신인상',
      en: 'High1 Popularity & Rookie',
      ja: 'High1 人気賞・新人賞',
      zh: 'High1 人气奖·新人奖', tw: 'High1 人氣獎·新人獎', vi: 'High1 Yêu thích·Tân binh',
      es: 'High1 Popularidad y Novato', pt: 'High1 Popularidade e Novato', th: 'High1 ยอดนิยม-ดาวรุ่ง', id: 'High1 Popularitas & Pendatang'},
    candidate: {
      ko: '쇼메이커 (허수)',
      en: 'ShowMaker (Heo Su)',
      ja: 'ShowMaker（ホ・ス）',
      zh: 'ShowMaker（许秀）', tw: 'ShowMaker（許秀）', 'vi': 'ShowMaker (Heo Su)',
      es: 'ShowMaker (Heo Su)', pt: 'ShowMaker (Heo Su)', th: 'ShowMaker (Heo Su)', id: 'ShowMaker (Heo Su)'},
    candidateNote: {
      ko: '4개 종목 20명 중 1명',
      en: 'one of 20 players across 4 titles',
      ja: '4種目20名から1名',
      zh: '4个项目 20名中选1名', tw: '4個專案 20名中選1名', 'vi': '1 trong 20 tuyển thủ của 4 bộ môn',
      es: '1 de 20 jugadores de 4 disciplinas', pt: '1 entre 20 jogadores de 4 modalidades', th: '1 จาก 20 ผู้เล่น 4 เกม', id: '1 dari 20 pemain di 4 cabang'},
    method: {
      ko: '팬 투표 100%',
      en: '100% fan vote',
      ja: 'ファン投票100%',
      zh: '粉丝投票 100%', tw: '粉絲投票 100%', 'vi': '100% bình chọn của fan',
      es: '100% voto de fans', pt: '100% voto dos fãs', th: 'โหวตแฟน 100%', id: '100% suara penggemar'},
    rule: {
      ko: '마이원픽 1일 1회 무료 투표',
      en: 'one free vote a day on My1Pick',
      ja: 'マイワンピックで1日1回無料投票',
      zh: 'My1Pick 每日免费一票', tw: 'My1Pick 每日免費一票', 'vi': 'mỗi ngày 1 phiếu miễn phí trên My1Pick',
      es: '1 voto gratis al día en My1Pick', pt: '1 voto grátis por dia no My1Pick', th: 'โหวตฟรีวันละ 1 ครั้งบน My1Pick', id: '1 suara gratis per hari di My1Pick'},
    url: 'https://fsn-app.my1pick.com/app/link'
  },
  {
    id: 'hiwon-rookie-2026',
    start: '2026-11-23',
    deadline: '2026-12-04T23:59:00+09:00',
    event: {
      ko: '2026 하이원 e스포츠 대상',
      en: '2026 High1 Esports Awards',
      ja: '2026 High1 eスポーツ大賞',
      zh: '2026 High1 电竞大奖', tw: '2026 High1 電競大獎', 'vi': 'Giải thưởng Esports High1 2026',
      es: 'Premios Esports High1 2026', pt: 'Prêmios Esports High1 2026', th: 'รางวัลอีสปอร์ต High1 2026', id: 'Penghargaan Esports High1 2026'},
    dk: true,
    title: {
      ko: '하이원 신인상 (LoL)',
      en: 'High1 Rookie of the Year (LoL)',
      ja: 'High1 新人賞（LoL）',
      zh: 'High1 最佳新人（LoL）', tw: 'High1 最佳新人（LoL）', 'vi': 'Tân binh xuất sắc nhất (LoL)',
      es: 'Novato del Año High1 (LoL)', pt: 'Novato do Ano High1 (LoL)', th: 'ดาวรุ่ง High1 (LoL)', id: 'Pendatang Terbaik High1 (LoL)'},
    calLabel: {
      ko: '하이원 인기상·신인상 마감',
      en: 'High1 Popularity & Rookie vote ends',
      ja: 'High1 人気賞・新人賞 締切',
      zh: 'High1 人气奖·新人奖截止', tw: 'High1 人氣獎·新人獎截止', vi: 'Hết hạn bình chọn High1',
      es: 'Cierra voto Popularidad y Novato High1', pt: 'Encerra voto Popularidade e Novato High1', th: 'ปิดโหวตยอดนิยม-ดาวรุ่ง High1', id: 'Penutupan voting Popularitas & Pendatang High1'},
    calTitle: {
      ko: '하이원 인기상·신인상 마감 · 쇼메이커·스매쉬',
      en: 'High1 Popularity & Rookie vote closes · ShowMaker·Smash',
      ja: 'High1 人気賞・新人賞 締切 · ShowMaker・Smash',
      zh: 'High1 人气奖·新人奖截止 · ShowMaker·Smash', tw: 'High1 人氣獎·新人獎截止 · ShowMaker·Smash', vi: 'Hết hạn bình chọn High1 · ShowMaker·Smash',
      es: 'Cierra voto High1 Popularidad y Novato · ShowMaker·Smash', pt: 'Encerra voto High1 Popularidade e Novato · ShowMaker·Smash', th: 'ปิดโหวต High1 ยอดนิยม-ดาวรุ่ง · ShowMaker·Smash', id: 'Penutupan voting High1 Popularitas & Pendatang · ShowMaker·Smash'},
    calSub: {
      ko: '2026 하이원 e스포츠 대상 · 23:59까지',
      en: '2026 High1 Esports Awards · until 23:59',
      ja: '2026 High1 eスポーツ大賞 · 23:59まで',
      zh: '2026 High1 电竞大奖 · 至 23:59', tw: '2026 High1 電競大獎 · 至 23:59', vi: 'Giải Esports High1 2026 · đến 23:59',
      es: 'Premios Esports High1 2026 · hasta las 23:59', pt: 'Prêmios Esports High1 2026 · até 23:59', th: 'รางวัลอีสปอร์ต High1 2026 · ถึง 23:59', id: 'Penghargaan Esports High1 2026 · sampai 23:59'},
    short: {
      ko: '하이원 인기상·신인상',
      en: 'High1 Popularity & Rookie',
      ja: 'High1 人気賞・新人賞',
      zh: 'High1 人气奖·新人奖', tw: 'High1 人氣獎·新人獎', vi: 'High1 Yêu thích·Tân binh',
      es: 'High1 Popularidad y Novato', pt: 'High1 Popularidade e Novato', th: 'High1 ยอดนิยม-ดาวรุ่ง', id: 'High1 Popularitas & Pendatang'},
    candidate: {
      ko: '스매쉬 (신금재)',
      en: 'Smash (Shin Geum-jae)',
      ja: 'Smash（シン・クムジェ）',
      zh: 'Smash（申锦财）', tw: 'Smash（申錦財）', 'vi': 'Smash (Shin Geum-jae)',
      es: 'Smash (Shin Geum-jae)', pt: 'Smash (Shin Geum-jae)', th: 'Smash (Shin Geum-jae)', id: 'Smash (Shin Geum-jae)'},
    candidateNote: {
      ko: '오형석·커리어 등과 경합',
      en: 'up against Oh Hyung-seok, Career and more',
      ja: 'オ・ヒョンソク、キャリアらと競う',
      zh: '与吴衡锡、Career 等竞争', tw: '與吳衡錫、Career 等競爭', 'vi': 'cạnh tranh cùng Oh Hyung-seok, Career…',
      es: 'compite con Oh Hyung-seok, Career y otros', pt: 'disputa com Oh Hyung-seok, Career e outros', th: 'แข่งกับ Oh Hyung-seok, Career และอื่นๆ', id: 'bersaing dengan Oh Hyung-seok, Career, dll.'},
    method: {
      ko: '팬 투표 50% + 위원회 50%',
      en: '50% fan vote + 50% committee',
      ja: 'ファン投票50%＋委員会50%',
      zh: '粉丝投票 50% + 委员会 50%', tw: '粉絲投票 50% + 委員會 50%', 'vi': '50% fan + 50% hội đồng',
      es: '50% fans + 50% comité', pt: '50% fãs + 50% comitê', th: 'แฟน 50% + คณะกรรมการ 50%', id: '50% penggemar + 50% komite'},
    rule: {
      ko: '마이원픽 1일 1회 무료 투표',
      en: 'one free vote a day on My1Pick',
      ja: 'マイワンピックで1日1回無料投票',
      zh: 'My1Pick 每日免费一票', tw: 'My1Pick 每日免費一票', 'vi': 'mỗi ngày 1 phiếu miễn phí trên My1Pick',
      es: '1 voto gratis al día en My1Pick', pt: '1 voto grátis por dia no My1Pick', th: 'โหวตฟรีวันละ 1 ครั้งบน My1Pick', id: '1 suara gratis per hari di My1Pick'},
    url: 'https://fsn-app.my1pick.com/app/link'
  },
  {
    /* 2026-12-02 구글 폼 원문 확인: 투표기간 26.12.2 ~ 26.12.07 23:59 · 1인당 1회 · 최대 6명
     * 최종 6명이 '스타즈'로 선정(1개 종목 최대 3명)되어 1년간 명예의 전당에 전시됩니다. */
    id: 'esports-hof-stars-2026',
    start: '2026-12-02',
    deadline: '2026-12-07T23:59:59+09:00',
    dk: true,
    event: {
      ko: '2026 이스포츠 명예의 전당 헌액식',
      en: '2026 Esports Hall of Fame Induction',
      ja: '2026 eスポーツ殿堂入り式典',
      zh: '2026 电竞名人堂 入选仪式', tw: '2026 電競名人堂 入選儀式', 'vi': 'Lễ vinh danh Đại sảnh Danh vọng Esports 2026',
      es: 'Salón de la Fama Esports 2026', pt: 'Hall da Fama dos Esports 2026', th: 'หอเกียรติยศอีสปอร์ต 2026', id: 'Hall of Fame Esports 2026'},
    title: {
      ko: "'스타즈' 팬 투표",
      en: "'Stars' fan vote",
      ja: '「スターズ」ファン投票',
      zh: '“明星”粉丝投票', tw: '「明星」粉絲投票', 'vi': 'Bình chọn fan "Stars"',
      es: 'Votación de fans «Stars»', pt: 'Votação dos fãs «Stars»', th: 'โหวตแฟน "Stars"', id: 'Voting penggemar "Stars"'},
    calLabel: {
      ko: '스타즈 팬 투표 마감',
      en: 'Stars fan vote ends',
      ja: 'スターズ投票 締切',
      zh: '明星投票截止', tw: '明星投票截止', vi: 'Hết hạn vote Stars',
      es: 'Cierra voto Stars', pt: 'Encerra votação Stars', th: 'ปิดโหวต Stars', id: 'Voting Stars ditutup'},
    calTitle: {
      ko: '스타즈 팬 투표 마감 · 카나비·딜라이트',
      en: 'Stars fan vote closes · Kanavi·Delight',
      ja: 'スターズ投票 締切 · Kanavi・Delight',
      zh: '明星投票截止 · Kanavi·Delight', tw: '明星投票截止 · Kanavi·Delight', vi: 'Hết hạn vote Stars · Kanavi·Delight',
      es: 'Cierra voto Stars · Kanavi·Delight', pt: 'Encerra votação Stars · Kanavi·Delight', th: 'ปิดโหวต Stars · Kanavi·Delight', id: 'Voting Stars ditutup · Kanavi·Delight'},
    calSub: {
      ko: '2026 이스포츠 명예의 전당 · 23:59까지',
      en: '2026 Esports Hall of Fame · until 23:59',
      ja: '2026 eスポーツ殿堂 · 23:59まで',
      zh: '2026 电竞名人堂 · 至 23:59', tw: '2026 電競名人堂 · 至 23:59', vi: 'Đại sảnh Danh vọng Esports 2026 · đến 23:59',
      es: 'Salón de la Fama Esports 2026 · hasta las 23:59', pt: 'Hall da Fama dos Esports 2026 · até 23:59', th: 'หอเกียรติยศอีสปอร์ต 2026 · ถึง 23:59', id: 'Hall of Fame Esports 2026 · sampai 23:59'},
    short: {
      ko: '명예의 전당 스타즈',
      en: 'Hall of Fame Stars',
      ja: '殿堂スターズ',
      zh: '名人堂明星', tw: '名人堂明星', vi: 'Hall of Fame Stars',
      es: 'Hall of Fame Stars', pt: 'Hall of Fame Stars', th: 'Hall of Fame Stars', id: 'Hall of Fame Stars'},
    candidate: {
      ko: '카나비 (서진혁) · 딜라이트 (유환중)',
      en: 'Kanavi (Seo Jin-hyeok) · Delight (Yoo Hwan-joong)',
      ja: 'Kanavi（ソ・ジニョク）・Delight（ユ・ファンジュン）',
      zh: 'Kanavi（徐进赫）· Delight（刘焕中）', tw: 'Kanavi（徐進赫）· Delight（劉煥中）',
      vi: 'Kanavi (Seo Jin-hyeok) · Delight (Yoo Hwan-joong)',
      es: 'Kanavi (Seo Jin-hyeok) · Delight (Yoo Hwan-joong)', pt: 'Kanavi (Seo Jin-hyeok) · Delight (Yoo Hwan-joong)',
      th: 'Kanavi (Seo Jin-hyeok) · Delight (Yoo Hwan-joong)', id: 'Kanavi (Seo Jin-hyeok) · Delight (Yoo Hwan-joong)'},
    candidateNote: {
      ko: 'LCK LoL 부문 · 6인 선정',
      en: 'LCK LoL · 6 inductees',
      ja: 'LCK LoL部門 · 6人選出',
      zh: 'LCK LoL 部门 · 选出 6 人', tw: 'LCK LoL 部門 · 選出 6 人', 'vi': 'LCK LoL · chọn 6 người',
      es: 'LCK LoL · 6 elegidos', pt: 'LCK LoL · 6 escolhidos', th: 'LCK LoL · คัด 6 คน', id: 'LCK LoL · 6 terpilih'},
    method: {
      ko: '구글 폼으로 투표',
      en: 'Vote on Google Forms',
      ja: 'Googleフォームで投票',
      zh: '在谷歌表单投票', tw: '在 Google 表單投票', 'vi': 'Bình chọn qua Google Form',
      es: 'Vota en Google Forms', pt: 'Vote no Google Forms', th: 'โหวตผ่าน Google Form', id: 'Voting lewat Google Form'},
    rule: {
      ko: '1인당 1회 · 최대 6명 선택',
      en: 'one vote per person · up to 6 picks',
      ja: '1人1回 · 最大6名まで選択',
      zh: '每人 1 次 · 最多选 6 人', tw: '每人 1 次 · 最多選 6 人', 'vi': '1 người 1 lần · chọn tối đa 6 người',
      es: '1 voto por persona · hasta 6 elegidos', pt: '1 voto por pessoa · até 6 escolhas', th: '1 คน 1 ครั้ง · เลือกได้สูงสุด 6 คน', id: '1 suara per orang · maksimal 6 pilihan'},
    url: 'https://docs.google.com/forms/d/e/1FAIpQLSdegPzxnA418itgS1JcXgaQg8PqedK8pzAGDWug7hK3u1psrA/viewform?pli=1'
  },
  {
    id: 'lck-alltime-high-team-2026',
    deadline: '2026-11-26T23:59:00+09:00',
    event: {
      ko: '2026 LCK 어워드',
      en: '2026 LCK Awards',
      ja: '2026 LCKアワード',
      zh: '2026 LCK 颁奖礼', tw: '2026 LCK 頒獎禮', 'vi': 'Lễ trao giải LCK 2026',
      es: 'Premios LCK 2026', pt: 'Prêmios LCK 2026', th: 'รางวัล LCK 2026', id: 'Penghargaan LCK 2026'},
    title: {
      ko: '업비트 ALL-TIME HIGH 팀 상',
      en: 'Upbit ALL-TIME HIGH Team Award',
      ja: 'Upbit ALL-TIME HIGH チーム賞',
      zh: 'Upbit ALL-TIME HIGH 战队奖', tw: 'Upbit ALL-TIME HIGH 戰隊獎', 'vi': 'Giải Đội tuyển Upbit ALL-TIME HIGH',
      es: 'Premio al Equipo ALL-TIME HIGH de Upbit', pt: 'Prêmio de Equipe ALL-TIME HIGH da Upbit', th: 'รางวัลทีม ALL-TIME HIGH โดย Upbit', id: 'Penghargaan Tim ALL-TIME HIGH Upbit'},
    calLabel: {
      ko: '업비트 팀 투표 마감',
      en: 'Upbit team vote closes',
      ja: 'Upbitチーム投票 締切',
      zh: 'Upbit 战队投票截止', tw: 'Upbit 戰隊投票截止', vi: 'Hết hạn bình chọn Upbit',
      es: 'Cierra voto de equipos Upbit', pt: 'Encerra voto de equipes Upbit', th: 'ปิดโหวตทีม Upbit', id: 'Penutupan voting tim Upbit'},
    candidate: {
      ko: '팬 팀 투표',
      en: 'fan team vote',
      ja: 'ファンチーム投票',
      zh: '粉丝战队投票', tw: '粉絲戰隊投票', 'vi': 'bình chọn đội của fan',
      es: 'voto de equipos de fans', pt: 'voto de equipes dos fãs', th: 'โหวตทีมโดยแฟน', id: 'voting tim oleh penggemar'},
    candidateNote: {
      ko: '시상식 12.16 치지직 롤파크',
      en: 'ceremony 12/16 at CHZZK LoL Park',
      ja: '授賞式12/16 CHZZK LoL Park',
      zh: '颁奖礼 12/16 CHZZK LoL Park', tw: '頒獎禮 12/16 CHZZK LoL Park', 'vi': 'lễ trao giải 16/12 tại CHZZK LoL Park',
      es: 'ceremonia 16/12 CHZZK LoL Park', pt: 'cerimônia 16/12 CHZZK LoL Park', th: 'พิธี 16/12 CHZZK LoL Park', id: 'upacara 16/12 CHZZK LoL Park'},
    method: {
      ko: '팬 팀 투표',
      en: 'fan team vote',
      ja: 'ファンチーム投票',
      zh: '粉丝战队投票', tw: '粉絲戰隊投票', 'vi': 'bình chọn đội của fan',
      es: 'voto de equipos de fans', pt: 'voto de equipes dos fãs', th: 'โหวตทีมโดยแฟน', id: 'voting tim oleh penggemar'},
    rule: {
      ko: '',
      en: '',
      ja: '',
      zh: '', tw: '', 'vi': '',
      es: '', pt: '', th: '', id: ''},
    url: 'https://lolesports.com/ko-KR/news/2026-lck-awards-voting-method-and-criteria'
  },
  {
    /* 2026-12-09 (수) 하루 — SOOP 멸망전(SLL) 팬 투표 (수아 님 확정 · v3.57.2)
     *  도란 선수가 방송국(choi15778)에 올린 'SLL 투표 부탁드립니다~' 글에서 확인했습니다.
     *  · 12.09 00:00 ~ 23:59 · 1일 1회 최대 2팀(투표 후 변경·취소 불가) · 결과 발표 12.10(목)
     *  · 추천 2팀: 뀨퍼스타k(najun2006·보니!·줄23·오뀨!·IgNarrr) · 낙구리방범대(너굴맨99·스맵임·미르34·최기명·안녕난정훈)
     *  팀 이름은 고유명사라 10개국어에서도 그대로 두고, 안내 문구만 각 언어로 적습니다. */
    id: 'sll-vote-2026-1209',
    start: '2026-12-09T00:00:00+09:00',
    deadline: '2026-12-09T23:59:00+09:00',
    timed: true,
    event: {
      ko: 'SOOP 멸망전 (SLL)',
      en: 'SOOP SLL Showdown',
      ja: 'SOOP SLL 決戦',
      zh: 'SOOP SLL 决战', tw: 'SOOP SLL 決戰', 'vi': 'SOOP SLL Quyết Chiến',
      es: 'SOOP SLL Showdown', pt: 'SOOP SLL Showdown', th: 'SOOP SLL ประลอง', id: 'SOOP SLL Showdown'},
    title: {
      ko: '팬 투표',
      en: 'Fan vote',
      ja: 'ファン投票',
      zh: '粉丝投票', tw: '粉絲投票', 'vi': 'Bình chọn của fan',
      es: 'Voto de los fans', pt: 'Votação dos fãs', th: 'โหวตโดยแฟน', id: 'Voting penggemar'},
    calLabel: {
      ko: 'SLL 멸망전 투표',
      en: 'SLL fan vote',
      ja: 'SLL ファン投票',
      zh: 'SLL 粉丝投票', tw: 'SLL 粉絲投票', vi: 'Bình chọn SLL',
      es: 'Voto SLL', pt: 'Votação SLL', th: 'โหวต SLL', id: 'Voting SLL'},
    calTitle: {
      ko: 'SLL 멸망전 투표 · 오늘 23:59 마감',
      en: 'SLL fan vote · closes today 23:59',
      ja: 'SLL ファン投票・本日23:59締切',
      zh: 'SLL 粉丝投票 · 今日 23:59 截止', tw: 'SLL 粉絲投票 · 今日 23:59 截止', vi: 'Bình chọn SLL · hết hạn hôm nay 23:59',
      es: 'Voto SLL · cierra hoy a las 23:59', pt: 'Votação SLL · encerra hoje às 23:59', th: 'โหวต SLL · ปิดวันนี้ 23:59', id: 'Voting SLL · tutup hari ini 23:59'},
    calSub: {
      ko: '뀨퍼스타k · 낙구리방범대 · 1일 1회 최대 2팀',
      en: 'Kkyu-perstar k · Nakguri Neighborhood Watch · once a day, up to 2 teams',
      ja: '뀨퍼스타k・낙구리방범대・1日1回 最大2チーム',
      zh: '뀨퍼스타k · 낙구리방범대 · 每日1次 最多2队', tw: '뀨퍼스타k · 낙구리방범대 · 每日1次 最多2隊',
      vi: '뀨퍼스타k · 낙구리방범대 · 1 lần/ngày, tối đa 2 đội',
      es: '뀨퍼스타k · 낙구리방범대 · una vez al día, hasta 2 equipos', pt: '뀨퍼스타k · 낙구리방범대 · uma vez ao dia, até 2 equipes',
      th: '뀨퍼스타k · 낙구리방범대 · วันละ 1 ครั้ง สูงสุด 2 ทีม', id: '뀨퍼스타k · 낙구리방범대 · sekali sehari, maks. 2 tim'},
    short: {
      ko: 'SLL 멸망전',
      en: 'SLL fan vote',
      ja: 'SLL ファン投票',
      zh: 'SLL 粉丝投票', tw: 'SLL 粉絲投票', vi: 'Bình chọn SLL',
      es: 'Voto SLL', pt: 'Votação SLL', th: 'โหวต SLL', id: 'Voting SLL'},
    candidate: {
      ko: '뀨퍼스타k · 낙구리방범대',
      en: '뀨퍼스타k · 낙구리방범대',
      ja: '뀨퍼스타k・낙구리방범대',
      zh: '뀨퍼스타k · 낙구리방범대', tw: '뀨퍼스타k · 낙구리방범대', 'vi': '뀨퍼스타k · 낙구리방범대',
      es: '뀨퍼스타k · 낙구리방범대', pt: '뀨퍼스타k · 낙구리방범대', th: '뀨퍼스타k · 낙구리방범대', id: '뀨퍼스타k · 낙구리방범대'},
    candidateNote: {
      ko: '응원하는 2팀 · 결과 발표 12.10(목)',
      en: 'our 2 teams · results on 12/10 (Thu)',
      ja: '応援する2チーム・結果発表 12/10(木)',
      zh: '应援的2支队伍 · 12/10(周四) 公布结果', tw: '應援的2支隊伍 · 12/10(週四) 公佈結果',
      vi: '2 đội chúng ta cổ vũ · công bố kết quả 10/12 (Thứ 5)',
      es: 'nuestros 2 equipos · resultados el 10/12 (jue)', pt: 'nossas 2 equipes · resultado em 10/12 (qui)',
      th: '2 ทีมที่เราเชียร์ · ประกาศผล 10/12 (พฤ)', id: '2 tim yang kita dukung · hasil 10/12 (Kam)'},
    method: {
      ko: '1일 1회 · 최대 2팀',
      en: 'once a day · up to 2 teams',
      ja: '1日1回・最大2チーム',
      zh: '每日1次 · 最多2队', tw: '每日1次 · 最多2隊', 'vi': '1 lần/ngày · tối đa 2 đội',
      es: 'una vez al día · hasta 2 equipos', pt: 'uma vez ao dia · até 2 equipes', th: 'วันละ 1 ครั้ง · สูงสุด 2 ทีม', id: 'sekali sehari · maks. 2 tim'},
    rule: {
      ko: '투표 후 변경·취소 불가',
      en: 'no changes once you vote',
      ja: '投票後の変更・取消はできません',
      zh: '投票后不可更改或取消', tw: '投票後不可更改或取消', 'vi': 'không thể đổi sau khi bỏ phiếu',
      es: 'no se puede cambiar tras votar', pt: 'não é possível alterar após votar', th: 'เปลี่ยนไม่ได้หลังโหวต', id: 'tidak bisa diubah setelah memilih'},
    url: 'https://gamevote.sooplive.com/?idx=157'
  }
];

/* 📅 캘린더 · 경기 기록 (지난 DK 공식 경기)
 *  DK_PATH 는 2026 월즈 여정을 화면용 문구로 들고 있고, 캘린더는 날짜로 계산해야 해서
 *  같은 경기를 ISO 날짜로 한 번 더 적어 둡니다. 새 경기는 /api/official 이 준 recent·next 를
 *  앱이 실행 중에 합칩니다. */
const MATCH_LOG = [
  {
    date: '2026-10-24',
    league: { ko: '2026 월즈', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 全球总决赛', tw: '2026 全球總決賽', vi: 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    round: { ko: '1라운드', en: 'Round 1', ja: '第1ラウンド', zh: '第1轮', tw: '第1輪', vi: 'Vòng 1', es: 'Ronda 1', pt: 'Rodada 1', th: 'รอบ 1', id: 'Ronde 1' },
    opp: 'G2', score: '1 : 0', win: true, url: 'https://lolesports.com/ko-KR/schedule'
  },
  {
    date: '2026-10-25',
    league: { ko: '2026 월즈', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 全球总决赛', tw: '2026 全球總決賽', vi: 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    round: { ko: '2라운드', en: 'Round 2', ja: '第2ラウンド', zh: '第2轮', tw: '第2輪', vi: 'Vòng 2', es: 'Ronda 2', pt: 'Rodada 2', th: 'รอบ 2', id: 'Ronde 2' },
    opp: 'T1', score: '1 : 0', win: true, url: 'https://lolesports.com/ko-KR/schedule'
  },
  {
    date: '2026-10-26',
    league: { ko: '2026 월즈', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 全球总决赛', tw: '2026 全球總決賽', vi: 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    round: { ko: '3라운드', en: 'Round 3', ja: '第3ラウンド', zh: '第3轮', tw: '第3輪', vi: 'Vòng 3', es: 'Ronda 3', pt: 'Rodada 3', th: 'รอบ 3', id: 'Ronde 3' },
    opp: 'MKOI', score: '2 : 0', win: true, url: 'https://lolesports.com/ko-KR/schedule'
  },
  {
    date: '2026-11-06',
    league: { ko: '2026 월즈', en: 'Worlds 2026', ja: '2026 ワールズ', zh: '2026 全球总决赛', tw: '2026 全球總決賽', vi: 'Worlds 2026', es: 'Mundial 2026', pt: 'Worlds 2026', th: 'Worlds 2026', id: 'Worlds 2026' },
    round: { ko: '8강', en: 'Quarterfinals', ja: 'ベスト8', zh: '八强', tw: '八強', vi: 'Tứ kết', es: 'Cuartos de final', pt: 'Quartas de final', th: 'รอบ 8 ทีม', id: 'Perempat final' },
    opp: 'BLG', score: '0 : 3', win: false, url: 'https://lolesports.com/ko-KR/schedule'
  }
];

/* 📅 캘린더 전용 일정 (홈 D-DAY 스트립에는 넣지 않는 것들)
 *  - 2026 하이원 e스포츠 대상 시상식: 12.17(목) 15:00 (본선 팬 투표 12.04 23:59 마감)
 *  새 일정은 여기에 한 줄씩 추가하면 캘린더에 바로 나옵니다. */
const CAL_EXTRA = [
  {
    id: 'hiwon-ceremony-2026',
    date: '2026-12-17',
    cat: 'cast',
    title: {
      ko: '2026 하이원 e스포츠 대상 시상식',
      en: '2026 High1 Esports Awards ceremony',
      ja: '2026 High1 eスポーツ大賞 授賞式',
      zh: '2026 High1 电竞大奖 颁奖礼', tw: '2026 High1 電競大獎 頒獎禮', vi: 'Lễ trao giải Esports High1 2026', es: 'Ceremonia de los High1 Esports Awards 2026', pt: 'Cerimônia do High1 Esports Awards 2026', th: 'พิธีมอบรางวัล High1 Esports Awards 2026', id: 'Upacara High1 Esports Awards 2026' },
    sub: {
      ko: '15:00 · 본선 투표 결과 발표',
      en: '15:00 · fan vote results announced',
      ja: '15:00 · 本戦投票の結果発表',
      zh: '15:00 · 公布投票结果', tw: '15:00 · 公佈投票結果', vi: '15:00 · công bố kết quả bình chọn', es: '15:00 · se anuncian los resultados del voto de fans', pt: '15:00 · divulgação do resultado dos fãs', th: '15:00 · ประกาศผลโหวตแฟน', id: '15:00 · hasil voting penggemar diumumkan' },
    url: 'https://fsn-app.my1pick.com/app/link'
  }
];

/* 📢 선수 SOOP 방송국 최신 공지 (2026-11-28 15:08 공개 API 로 확인)
 *  /api/notices 가 서버에 저장된 최신 공지를 주면 그것을 우선 쓰고, 없을 때 이 값으로 캘린더를 채웁니다.
 *  date 는 공지가 말하는 방송 날짜, posted 는 공지가 올라온 날입니다. */
const SOOP_NOTICES = [
  {
    player: 'showmaker', soop: 'showmakerr', titleNo: 213808933,
    posted: '2026-11-28', date: '2026-11-29',
    title: {
      ko: '11월 29일 방송공지',
      en: 'Nov 29 stream notice',
      ja: '11月29日 配信告知',
      zh: '11月29日 直播公告', tw: '11月29日 直播公告', vi: 'Thông báo phát sóng 29/11', es: 'Aviso de emisión del 29 de noviembre', pt: 'Aviso de transmissão de 29 de novembro', th: 'ประกาศไลฟ์วันที่ 29 พฤศจิกายน', id: 'Pengumuman siaran 29 November' },
    url: 'https://ch.sooplive.co.kr/showmakerr/post/213808933'
  },
  {
    player: 'doran', soop: 'choi15778', titleNo: 202801017,
    posted: '2026-07-29', date: '2026-07-29',
    title: {
      ko: 'T1 LoL 선수단 방송국 구독&구독플러스 혜택 안내',
      en: 'T1 LoL squad channel subscription benefits',
      ja: 'T1 LoL 選手団チャンネル登録特典のご案内',
      zh: 'T1 LoL 选手团频道订阅福利说明', tw: 'T1 LoL 選手團頻道訂閱福利說明', vi: 'Quyền lợi đăng ký kênh T1 LoL', es: 'Ventajas de suscripción al canal del equipo LoL de T1', pt: 'Benefícios de assinatura do canal do time de LoL da T1', th: 'สิทธิประโยชน์การติดตามช่องทีม LoL T1', id: 'Keuntungan langganan kanal tim LoL T1' },
    url: 'https://ch.sooplive.co.kr/choi15778/post/202801017'
  },
  {
    player: 'smash', soop: 'tlsrmawo', titleNo: 199293067,
    posted: '2026-06-21', date: '2026-06-21',
    title: {
      ko: '2026 Cross Regional - LoL DAY2 DK Smash 출전 안내',
      en: '2026 Cross Regional LoL Day 2 · DK Smash',
      ja: '2026 Cross Regional LoL DAY2 DK Smash 出場案内',
      zh: '2026 Cross Regional LoL DAY2 DK Smash 出战公告', tw: '2026 Cross Regional LoL DAY2 DK Smash 出戰公告', vi: 'Cross Regional 2026 LoL DAY2 · DK Smash', es: '2026 Cross Regional LoL día 2 · DK Smash', pt: '2026 Cross Regional LoL dia 2 · DK Smash', th: '2026 Cross Regional LoL วันที่ 2 · DK Smash', id: '2026 Cross Regional LoL Hari 2 · DK Smash' },
    url: 'https://ch.sooplive.co.kr/tlsrmawo/post/199293067'
  }
];

/* 🎁 팬 서포트 모음 — 2026-12-03 스매쉬 데뷔 2주년(@positiiivez)을 더하며 1건 → 배열로.
 *  · 쇼메이커 9주년(쇼랑단 구함): 모금 2026.11.29 ~ 12.28 · 메시지북 2026.11.29 ~ 12.22(v3.67.46 주최자 공지 12.21 연장) · 팬아트·사진 2026.12.28(7일 연장 · 폼 마감 후 이메일) · 드랍 2027.01.19(2군 챌코 기준)
 *  · 스매쉬 2주년(@positiiivez): 모금 2026.12.03 ~ 2027.01.03 · 메시지북 2026.12.31 까지 · 드랍 전달 2027.01.24(주최자 예정일)
 *  이름·기간·링크·포스터·계좌·참여 폼만 여기서 고칩니다. account 가 있는 서포트만 팝업·캘린더 상세에
 *  계좌·안내 블록을 그립니다(특전은 account.perks 가 true 인 서포트만 — 스매쉬 원문에는 특전 안내가 없습니다).
 *  forms 에 있는 링크만 버튼으로 그립니다(입금폼 · 메시지북).
 *  문구는 i18n.js(sup.*) 10개국어. */
const SUPPORTS = [
  {
    id: 'showmaker-9th',
    player: 'showmaker',
    /* v3.33.0 — 이 서포트가 어떤 기념일인지: 앱 응원 CTA 의 기념일 태그(🏆 데뷔 기념)와 서버 태그 마감에 씁니다. */
    anniversary: 'debut',
    name: {
      ko: '쇼메이커 9주년 서포트', en: 'ShowMaker 9th anniversary support',
      ja: 'ShowMaker 9周年サポート', zh: 'ShowMaker 9周年应援', tw: 'ShowMaker 9週年應援', vi: 'Ủng hộ ShowMaker 9 năm',
      es: 'Apoyo por el 9.º aniversario de ShowMaker', pt: 'Apoio de 9 anos do ShowMaker',
      th: 'ซัพพอร์ตครบ 9 ปีของ ShowMaker', id: 'Dukungan 9 tahun ShowMaker'
    },
    short: {
      ko: '쇼메이커 9주년', en: 'ShowMaker 9th', ja: 'ShowMaker 9周年', zh: 'ShowMaker 9周年', tw: 'ShowMaker 9週年', vi: 'ShowMaker 9 năm',
      es: 'ShowMaker 9.º', pt: 'ShowMaker 9 anos', th: 'ShowMaker 9 ปี', id: 'ShowMaker 9 th'
    },
    /* v3.39.0 — 주최자 이름도 언어별로(화면은 L(s.host)). 예전에는 한국어 문자열 하나라
     * ZH·TW·ES·TH 화면에 '쇼랑단 구함'이 그대로 남았습니다. */
    host: {
      ko: '쇼랑단 구함', en: 'ShowMaker fan club', ja: 'ショラン団',
      zh: 'ShowMaker 粉丝团', tw: 'ShowMaker 粉絲團',
      vi: 'Fanclub ShowMaker', es: 'Club de fans de ShowMaker',
      pt: 'Fã-clube do ShowMaker', th: 'แฟนคลับ ShowMaker',
      id: 'Fans club ShowMaker'
    },
    url: 'https://x.com/O722O119/status/2126914903198072863',
    poster: './assets/showmaker-9th-support.jpg',
    fund: { start: '2026-11-29', end: '2026-12-28' },
    /* v3.67.46 — 주최자 X 공지(2026-12-21, @O722O119) 기간 연장: 메북 12.22(1일) · 팬아트·사진 12.28(7일).
     *  팬아트·사진은 메시지북 폼 마감 뒤 닉네임과 함께 이메일로 받습니다(필수 응원 메시지만 써도 OK). */
    messagebook: { start: '2026-11-29', end: '2026-12-22' },
    fanart: { end: '2026-12-28', email: 'smk23zip@gmail.com' },
    deliver: { date: '2027-01-19', note: { ko: '2군 챌코 기준 9주년', en: '9th year by Challengers (2nd team)', ja: '2軍チャレンジャーズ基準9周年', zh: '以二队挑战者联赛计第9年', tw: '以二隊挑戰者聯賽計第9年', 'vi': 'Năm thứ 9 tính theo đội 2 Challengers', es: '9.º año según Challengers (equipo B)', pt: '9.º ano pelos Challengers (time B)', th: 'ปีที่ 9 ตาม Challengers (ทีมชุดสอง)', id: 'Tahun ke-9 menurut Challengers (tim kedua)' } },
    /* 포스터에 적힌 입금·문의 정보 — 한 곳만 고치면 팝업·캘린더 상세에 모두 반영됩니다. */
    account: {
      bank: { ko: '카카오뱅크', en: 'KakaoBank', ja: 'カカオバンク', zh: 'KakaoBank', tw: 'KakaoBank', 'vi': 'KakaoBank', es: 'KakaoBank', pt: 'KakaoBank', th: 'KakaoBank', id: 'KakaoBank' }, bankNo: '3333-23-2643386 ㅈㄱㅁ',
      paypal: 'smk23zip@gmail.com', email: 'smk23zip@gmail.com',
      minKrw: 10000, perks: true
    },
    /* 주최자가 연 참여 폼 — 입금폼(네이버 폼) · 메시지북(구글 폼) */
    forms: {
      deposit: 'https://form.naver.com/response/1sj8HCuzty2',
      messagebook: 'https://docs.google.com/forms/d/e/1FAIpQLSdBgk-C8ToYpf5MP4DmlDxl1rGVs5DUEU5_0vhJRT1QXPFG0A/viewform?pli=1'
    }
  },
  {
    id: 'smash-2nd',
    player: 'smash',
    anniversary: 'debut',
    name: {
      ko: '스매쉬 2주년 서포트', en: 'Smash 2nd debut anniversary support',
      ja: 'Smash デビュー2周年サポート', zh: 'Smash 出道2周年应援', tw: 'Smash 出道2週年應援', vi: 'Ủng hộ Smash 2 năm ra mắt',
      es: 'Apoyo por el 2.º aniversario de Smash', pt: 'Apoio de 2 anos do Smash',
      th: 'ซัพพอร์ตครบ 2 ปีของ Smash', id: 'Dukungan 2 tahun Smash'
    },
    short: {
      ko: '스매쉬 2주년', en: 'Smash 2nd', ja: 'Smash 2周年', zh: 'Smash 2周年', tw: 'Smash 2週年', vi: 'Smash 2 năm',
      es: 'Smash 2.º', pt: 'Smash 2 anos', th: 'Smash 2 ปี', id: 'Smash 2 th'
    },
    host: '@positiiivez',
    url: 'https://x.com/positiiivez/status/2128159289252741483',
    /* 주최자가 올린 원본 포스터 그대로 (입금 계좌가 포스터 안에 있습니다) */
    poster: './assets/smash-2nd-support.webp',
    fund: { start: '2026-12-03', end: '2027-01-03' },
    /* 원문에 "메시지북 2026년 12월 31일까지"만 적혀 있어 시작일 없이 마감만 씁니다. */
    messagebook: { start: null, end: '2026-12-31' },
    /* 주최자가 맞추려는 예정일 — 확정 전이라 '예정'을 함께 적습니다. */
    deliver: {
      date: '2027-01-24',
      note: {
        ko: '예정 · 주최자 준비 일정', en: 'planned · host target date',
        ja: '予定 · 主催者準備日程', zh: '预计 · 主办方准备日程', tw: '預計 · 主辦準備日程', vi: 'dự kiến · theo chủ dự án',
        es: 'previsto · fecha del organizador', pt: 'previsto · data do organizador',
        th: 'กำหนดไว้ · ตามผู้จัด', id: 'rencana · per organisator'
      }
    },
    /* 주최자 공지에 적힌 입금 계좌 — PayPal·이메일 언급은 없어 계좌만 보여 줍니다.
     * 특전 안내가 없으므로 perks 는 false (특전 박스를 그리지 않습니다). */
    account: {
      bank: { ko: '하나은행', en: 'Hana Bank', ja: 'ハナ銀行', zh: '韩亚银行', tw: '韓亞銀行', 'vi': 'Hana Bank', es: 'Hana Bank', pt: 'Hana Bank', th: 'Hana Bank', id: 'Hana Bank' }, bankNo: '213-910226-96107 ㅇㅅㅈ',
      paypal: '', email: '',
      minKrw: 10000, perks: false
    },
    /* 스매쉬는 메시지북 폼만 (입금은 @positiiivez DM 으로 안내) */
    forms: {
      messagebook: 'https://docs.google.com/forms/d/e/1FAIpQLSd8qY82r-9bwVdjfUMmtgHmMAJvs25Z0D9VHlWx6fI9evYZAw/viewform?pli=1'
    }
  }
];
/* 기존 한 건짜리 코드(다른 도구·검사 스크립트)가 SUPPORT 를 봐도 첫 서포트로 동작하게 남겨 둡니다. */
const SUPPORT = SUPPORTS[0];

/* Data Dragon 이미지 CDN (챔피언·스펠 아이콘) — api/_lib/champions.js 와 같은 버전 */
const DD_CDN = 'https://ddragon.leagueoflegends.com/cdn/16.23.1';

/* Riot 은 스펠 숫자 id → 영어 이름('Flash')을 주고, 아이콘 파일 이름은 'SummonerFlash' 입니다. */
const SPELL_IMG = {
  'Flash': 'SummonerFlash', 'Teleport': 'SummonerTeleport', 'Ignite': 'SummonerDot',
  'Ghost': 'SummonerHaste', 'Heal': 'SummonerHeal', 'Smite': 'SummonerSmite',
  'Barrier': 'SummonerBarrier', 'Exhaust': 'SummonerExhaust', 'Cleanse': 'SummonerBoost',
  'Mark': 'SummonerSnowball', 'Snowball': 'SummonerSnowball',
  /* 시안 — Data Dragon 의 아레나 도주(Flee) 파일명 (기존: Flee → 403 깨짐) */
  'Flee': 'SummonerCherryHold'
};

/* 팬 추천 유튜브 'DK Insight' — 2026-12-04 22:2x 직접 확인
 *  - 채널: https://www.youtube.com/@DplusKia-Insight (채널 ID UCYbnoKfFiuOeKzWcbXorLfg) · 5.93K 구독자 · 영상 200개
 *  - 영상: 채널 RSS(feeds/videos.xml)에서 받은 실제 제목·업로드일·조회수 (조회수는 확인 시점 값)
 *  - 운영자 요청: 채널명은 'DK Insight' 로만 표기, 영상은 내려받지 않고 원본 유튜브 링크로 연결
 */
const DK_INSIGHT = {
  name: 'DK Insight',
  handle: '@DplusKia-Insight',
  url: 'https://www.youtube.com/@DplusKia-Insight',
  avatar: 'https://yt3.googleusercontent.com/_nKE0cn5IyVcUjAb_xjis-EdWhDbjdKvTJZEUNcTjs9Myn1mKHyMiIS8JQrI7NLj9VVkfH0AwQ=s88-c-k-c0x00ffffff-no-rj',
  tagline: '디플러스 기아 분석 · 경기 리뷰',
  subscribers: 5930,
  videoCount: 200,
  checkedAt: '2026-12-04T22:24:00+09:00',
  picks: [
    { id: 'D9cxNTuEXeE', title: '2027 Dplus KIA [ ] DKSSD', published: '2026-12-03T12:19:44+00:00', views: 111728, feat: true },
    { id: 'x-Ryzju4xBY', title: 'Q&A 많은 참여 부탁드립니다.', published: '2026-12-03T21:23:55+00:00', views: 1215 },
    { id: 'f60sQhdOIc0', title: 'Welcome to Dplus KIA, DELIGHT.', published: '2026-11-24T13:07:02+00:00', views: 49738 },
    { id: '8hNA55fIXVE', title: 'Thank you, DK Lucid!', published: '2026-12-03T09:31:32+00:00', views: 4447 }
  ]
};
