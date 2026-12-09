/* 🙈 스포일러 방지 (v3.58.0)
 *
 * 구독자가 알림 설정에서 '스포일러 방지'를 켜면(prefs.spoilerBlock === true),
 * 서버는 **결과 알림**만 발송 목록에서 뺍니다.
 *   · 결과 알림: 솔랭 한 판 결과 · 솔랭 여러 판 묶음 · (있으면) 공식 경기 결과
 *   · 그대로 보내는 알림: 공식 경기 새 일정 · 경기 시작 전 · 인게임 시작 · 라이브 방송 · 방송국 공지
 *
 * 왜 서버에서 빼나: 서비스워커에서 표시만 막으면, 알림을 '표시'해야 한다고 요구하는
 * 브라우저(iOS 포함)가 구독을 해지할 수 있습니다. 그래서 발송 자체를 하지 않습니다.
 *
 * 기존 설정 상속: 공식 경기 알림을 이미 꺼 둔 기기는 prefs.official === false 라
 * 공식 경기 결과 알림도 함께 오지 않습니다(아래 officialResultAllowed).
 */
function resultBlocked(prefs) {
  return !!(prefs && prefs.spoilerBlock === true);
}

/* 공식 경기 '결과' 알림 대상 — 공식 경기 알림을 켜 두었고, 스포일러 방지를 켜지 않은 기기 */
function officialResultAllowed(prefs) {
  if (!prefs || prefs.official === false) return false;
  return !resultBlocked(prefs);
}

module.exports = { resultBlocked, officialResultAllowed };
