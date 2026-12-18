/* 챔피언·소환사 주문 id 표 (Riot Data Dragon 16.23.1 en_US) — tools/make_riot_names.js 로 생성
 * Spectator-V5 · Match-V5 는 championId / spell1Id / spell2Id 숫자만 주기 때문에
 * 서버에서 이 표로 영어 이름을 붙이고, 화면(app.js)이 data.js 의 CHAMPIONS·SPELLS 로 다시 번역합니다.
 * 이 파일은 손으로 고치지 말고 tools/make_riot_names.js 를 다시 돌려 주세요. */

/* 숫자 id → 영어 챔피언 이름 */
const CHAMPION_BY_ID = {
  1: 'Annie',
  2: 'Olaf',
  3: 'Galio',
  4: 'TwistedFate',
  5: 'XinZhao',
  6: 'Urgot',
  7: 'Leblanc',
  8: 'Vladimir',
  9: 'Fiddlesticks',
  10: 'Kayle',
  11: 'MasterYi',
  12: 'Alistar',
  13: 'Ryze',
  14: 'Sion',
  15: 'Sivir',
  16: 'Soraka',
  17: 'Teemo',
  18: 'Tristana',
  19: 'Warwick',
  20: 'Nunu',
  21: 'MissFortune',
  22: 'Ashe',
  23: 'Tryndamere',
  24: 'Jax',
  25: 'Morgana',
  26: 'Zilean',
  27: 'Singed',
  28: 'Evelynn',
  29: 'Twitch',
  30: 'Karthus',
  31: 'Chogath',
  32: 'Amumu',
  33: 'Rammus',
  34: 'Anivia',
  35: 'Shaco',
  36: 'DrMundo',
  37: 'Sona',
  38: 'Kassadin',
  39: 'Irelia',
  40: 'Janna',
  41: 'Gangplank',
  42: 'Corki',
  43: 'Karma',
  44: 'Taric',
  45: 'Veigar',
  48: 'Trundle',
  50: 'Swain',
  51: 'Caitlyn',
  53: 'Blitzcrank',
  54: 'Malphite',
  55: 'Katarina',
  56: 'Nocturne',
  57: 'Maokai',
  58: 'Renekton',
  59: 'JarvanIV',
  60: 'Elise',
  61: 'Orianna',
  62: 'MonkeyKing',
  63: 'Brand',
  64: 'LeeSin',
  67: 'Vayne',
  68: 'Rumble',
  69: 'Cassiopeia',
  72: 'Skarner',
  74: 'Heimerdinger',
  75: 'Nasus',
  76: 'Nidalee',
  77: 'Udyr',
  78: 'Poppy',
  79: 'Gragas',
  80: 'Pantheon',
  81: 'Ezreal',
  82: 'Mordekaiser',
  83: 'Yorick',
  84: 'Akali',
  85: 'Kennen',
  86: 'Garen',
  89: 'Leona',
  90: 'Malzahar',
  91: 'Talon',
  92: 'Riven',
  96: 'KogMaw',
  98: 'Shen',
  99: 'Lux',
  101: 'Xerath',
  102: 'Shyvana',
  103: 'Ahri',
  104: 'Graves',
  105: 'Fizz',
  106: 'Volibear',
  107: 'Rengar',
  110: 'Varus',
  111: 'Nautilus',
  112: 'Viktor',
  113: 'Sejuani',
  114: 'Fiora',
  115: 'Ziggs',
  117: 'Lulu',
  119: 'Draven',
  120: 'Hecarim',
  121: 'Khazix',
  122: 'Darius',
  126: 'Jayce',
  127: 'Lissandra',
  131: 'Diana',
  133: 'Quinn',
  134: 'Syndra',
  136: 'AurelionSol',
  141: 'Kayn',
  142: 'Zoe',
  143: 'Zyra',
  145: 'Kaisa',
  147: 'Seraphine',
  150: 'Gnar',
  154: 'Zac',
  157: 'Yasuo',
  161: 'Velkoz',
  163: 'Taliyah',
  164: 'Camille',
  166: 'Akshan',
  200: 'Belveth',
  201: 'Braum',
  202: 'Jhin',
  203: 'Kindred',
  221: 'Zeri',
  222: 'Jinx',
  223: 'TahmKench',
  233: 'Briar',
  234: 'Viego',
  235: 'Senna',
  236: 'Lucian',
  238: 'Zed',
  240: 'Kled',
  245: 'Ekko',
  246: 'Qiyana',
  254: 'Vi',
  266: 'Aatrox',
  267: 'Nami',
  268: 'Azir',
  350: 'Yuumi',
  360: 'Samira',
  412: 'Thresh',
  420: 'Illaoi',
  421: 'RekSai',
  427: 'Ivern',
  429: 'Kalista',
  432: 'Bard',
  497: 'Rakan',
  498: 'Xayah',
  516: 'Ornn',
  517: 'Sylas',
  518: 'Neeko',
  523: 'Aphelios',
  526: 'Rell',
  555: 'Pyke',
  711: 'Vex',
  777: 'Yone',
  799: 'Ambessa',
  800: 'Mel',
  804: 'Yunara',
  805: 'Locke',
  875: 'Sett',
  876: 'Lillia',
  887: 'Gwen',
  888: 'Renata',
  893: 'Aurora',
  895: 'Nilah',
  897: 'KSante',
  901: 'Smolder',
  902: 'Milio',
  904: 'Zaahen',
  910: 'Hwei',
  950: 'Naafiri'
};

/* 숫자 id → 영어 소환사 주문 이름 */
const SPELL_BY_ID = {
  1: 'Cleanse',
  3: 'Exhaust',
  4: 'Flash',
  6: 'Ghost',
  7: 'Heal',
  11: 'Smite',
  12: 'Teleport',
  13: 'Clarity',
  14: 'Ignite',
  21: 'Barrier',
  30: 'To the King!',
  31: 'Poro Toss',
  32: 'Mark',
  39: 'Mark',
  54: 'Placeholder',
  55: 'Placeholder and Attack-Smite',
  71: 'Cleanse',
  73: 'Exhaust',
  74: 'Flash',
  75: 'Clairvoyance',
  76: 'Ghost',
  77: 'Heal',
  705: 'Fortify',
  709: 'Rally',
  711: 'Smite',
  712: 'Teleport',
  713: 'Clarity',
  714: 'Ignite',
  716: 'Surge',
  720: 'Promote',
  721: 'Barrier',
  777: 'Revive',
  2201: 'Flee',
  2202: 'Flash'
};

function championName(id) { return CHAMPION_BY_ID[id] || ""; }
function spellName(id) { return SPELL_BY_ID[id] || ""; }

/* ───────── 푸시 알림 이미지 (v3.20.0) ─────────
/* 웹 푸시에 챔피언 썸네일(icon)과 16:9 스플래시(image)를 함께 보냅니다.
 *  - v3.67.28: 우리 서버(assets/champ/)에 경량화해 내장한 아이콘(72px PNG)·배너(600px JPG)를 써서
 *    Riot 외부 서버 지연을 없앱니다. 내장 목록에 없는 신챔프만 Data Dragon 으로 폴백합니다. */
const DD_VERSION = '16.23.1';
const DD_ROOT = 'https://ddragon.leagueoflegends.com/cdn';
const BUNDLED_CHAMPS = new Set(Object.values(CHAMPION_BY_ID));

function championIcon(key) {
  if (!key) return '';
  if (BUNDLED_CHAMPS.has(key)) return './assets/champ/icon/' + encodeURIComponent(key) + '.png';
  return DD_ROOT + '/' + DD_VERSION + '/img/champion/' + encodeURIComponent(key) + '.png';
}
function championSplash(key) {
  if (!key) return '';
  if (BUNDLED_CHAMPS.has(key)) return './assets/champ/splash/' + encodeURIComponent(key) + '.jpg';
  return DD_ROOT + '/img/champion/splash/' + encodeURIComponent(key) + '_0.jpg';
}

/* 챔피언 id(숫자) → Data Dragon 영문 키. id 가 없으면 넘겨받은 이름을 키로 씁니다.
 * (Match-V5 의 championName 은 보통 영문 키지만, 저장된 옛 요약·테스트 픽스처에는
 *  한글 이름이 섞여 있을 수 있어 영문·숫자만 있는 이름만 키로 인정합니다.) */
function championKey(id, name) {
  const byId = championName(id);
  if (byId) return byId;
  const s = String(name == null ? '' : name);
  if (!s) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 .'\-]*$/.test(s)) return '';
  return s.replace(/[^A-Za-z0-9]/g, '');
}

module.exports = {
  CHAMPION_BY_ID, SPELL_BY_ID, championName, spellName,
  championKey, championIcon, championSplash,
  VERSION: DD_VERSION
};
