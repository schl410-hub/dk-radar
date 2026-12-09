#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.59.0 기록실 문구(V359)를 i18n.js 에 넣습니다 (10개국어 같은 키)."""
import json, pathlib

K = {}  # key -> [ko, en, ja, zh, tw, vi, es, pt, th, id]

def add(key, *vals):
    assert len(vals) == 10, (key, len(vals))
    K[key] = list(vals)

add('rc.title', '기록실', 'Records Room', '記録室', '记录室', '記錄室', 'Phòng ghi chép', 'Sala de récords', 'Sala de recordes', 'ห้องบันทึก', 'Ruang Rekor')
add('rc.new', 'NEW', 'NEW', 'NEW', 'NEW', 'NEW', 'MỚI', 'NUEVO', 'NOVO', 'ใหม่', 'BARU')
add('rc.sub', "5인의 프로 통산 챔피언 픽 · 연도별 추이 · 최다 픽",
    "Five players' pro career champion picks, year-by-year trends, most played",
    '5人のプロ通算チャンピオンピック・年別推移・最多ピック',
    '五人的职业生涯英雄选择 · 逐年走势 · 最多选择',
    '五人的職業生涯英雄選擇 · 逐年走勢 · 最多選擇',
    'Champion của 5 người qua sự nghiệp · xu hướng theo năm · nhiều nhất',
    'Campeones de los 5 en su carrera · evolución por año · más jugados',
    'Campeões dos 5 na carreira · evolução por ano · mais jogados',
    'แชมเปียนตลอดอาชีพของ 5 คน · แนวโน้มรายปี · เล่นมากที่สุด',
    'Champion sepanjang karier 5 orang · tren per tahun · paling sering')
add('rc.tabsAria', '기록실 보기', 'Records view', '記録室の表示', '记录室视图', '記錄室檢視', 'Chế độ xem', 'Vistas de récords', 'Visões de recordes', 'มุมมองบันทึก', 'Tampilan rekor')
add('rc.tabReport', '통산 리포트', 'Career report', '通算レポート', '生涯报告', '生涯報告', 'Báo cáo sự nghiệp', 'Informe de carrera', 'Relatório de carreira', 'รายงานอาชีพ', 'Laporan karier')
add('rc.tabDex', '챔피언 도감', 'Champion dex', 'チャンピオン図鑑', '英雄图鉴', '英雄圖鑑', 'Bộ sưu tập champion', 'Dex de campeones', 'Dex de campeões', 'สารานุกรมแชมเปียน', 'Dex champion')
add('rc.tabShelf', '시즌 책장', 'Season shelf', 'シーズン本棚', '赛季书架', '賽季書架', 'Kệ mùa giải', 'Estante de temporadas', 'Estante de temporadas', 'ชั้นseason', 'Rak musim')
add('rc.whoAria', '선수 선택', 'Choose a player', '選手を選ぶ', '选择选手', '選擇選手', 'Chọn tuyển thủ', 'Elige un jugador', 'Escolha um jogador', 'เลือกผู้เล่น', 'Pilih pemain')
add('rc.all', '전체 5인', 'All five', '5人全体', '全部五人', '全部五人', 'Cả 5 người', 'Los cinco', 'Todos os cinco', 'ทั้ง 5 คน', 'Kelima')
add('rc.allPicks', '5인 합산', 'Combined', '5人合算', '五人合计', '五人合計', 'Tổng hợp 5 người', 'Suma de los 5', 'Soma dos 5', 'รวม 5 คน', 'Gabungan 5')
add('rc.cmp', '5인 비교', 'Compare five', '5人比較', '五人对比', '五人對比', 'So sánh 5 người', 'Comparar a los 5', 'Comparar os 5', 'เทียบ 5 คน', 'Bandingkan 5')
add('rc.cmpSub', '나란히 보기', 'side by side', '並べて見る', '并排查看', '並排檢視', 'xem cạnh nhau', 'lado a lado', 'lado a lado', 'วางเทียบกัน', 'berdampingan')
add('rc.seasonsN', '{n}시즌', '{n} seasons', '{n}シーズン', '{n}个赛季', '{n}個賽季', '{n} mùa', '{n} temporadas', '{n} temporadas', '{n} ซีซัน', '{n} musim')
add('rc.champsN', '{n}종', '{n} champs', '{n}体', '{n}个', '{n}個', '{n} vị', '{n} campeones', '{n} campeões', '{n} ตัว', '{n} champion')
add('rc.sigLine', '{name} · {role} · {picks}픽 {wr} — 가장 많이 깬 카드',
    '{name} · {role} · {picks} picks, {wr} — most-played card',
    '{name} · {role} · {picks}ピック {wr} — 最も多く使ったカード',
    '{name} · {role} · {picks}场 {wr} — 最常使用的英雄',
    '{name} · {role} · {picks}場 {wr} — 最常使用的英雄',
    '{name} · {role} · {picks} trận {wr} — vị tướng dùng nhiều nhất',
    '{name} · {role} · {picks} partidas {wr} — su campeón más usado',
    '{name} · {role} · {picks} partidas {wr} — seu campeão mais usado',
    '{name} · {role} · {picks} เกม {wr} — แชมเปียนที่ใช้มากที่สุด',
    '{name} · {role} · {picks} game {wr} — champion paling sering dipakai')
add('rc.games', '통산 경기', 'Career games', '通算試合', '生涯比赛', '生涯比賽', 'Trận sự nghiệp', 'Partidas de carrera', 'Partidas na carreira', 'เกมตลอดอาชีพ', 'Game karier')
add('rc.uniqueShort', '고유 챔피언', 'Unique champs', '使用チャンピオン', '使用英雄', '使用英雄', 'Tướng khác nhau', 'Campeones únicos', 'Campeões únicos', 'แชมเปียนที่ใช้', 'Champion unik')
add('rc.wins', '승', 'Wins', '勝', '胜', '勝', 'Thắng', 'Victorias', 'Vitórias', 'ชนะ', 'Menang')
add('rc.losses', '패', 'Losses', '敗', '负', '負', 'Thua', 'Derrotas', 'Derrotas', 'แพ้', 'Kalah')
add('rc.winRate', '통산 승률', 'Career win rate', '通算勝率', '生涯胜率', '生涯勝率', 'Tỉ lệ thắng', 'Winrate de carrera', 'Winrate na carreira', 'อัตราชนะ', 'Win rate karier')
add('rc.insight', '{year}년 {n}종으로 커리어 최다 폭을 찍었어요. 통산 상위 3개 챔피언({names})이 전체 경기의 {share}를 차지합니다.',
    '{year} was the widest year at {n} champions. The top 3 champions ({names}) cover {share} of all games.',
    '{year}年に{n}体で自己最多。通算上位3体({names})が全試合の{share}を占めます。',
    '{year}年用到{n}个英雄，是生涯最广的一年。使用最多的3个英雄({names})占全部比赛的{share}。',
    '{year}年用到{n}個英雄，是生涯最廣的一年。使用最多的3個英雄({names})占全部比賽的{share}。',
    'Năm {year} rộng nhất với {n} tướng. Ba tướng nhiều nhất ({names}) chiếm {share} tổng số trận.',
    'En {year} llegó a {n} campeones, su año más amplio. Sus 3 campeones más usados ({names}) cubren el {share} de las partidas.',
    'Em {year} chegou a {n} campeões, seu ano mais amplo. Os 3 campeões mais usados ({names}) somam {share} das partidas.',
    'ปี {year} ใช้ {n} แชมเปียน กว้างที่สุดในอาชีพ สามแชมเปียนที่ใช้มากสุด ({names}) คิดเป็น {share} ของเกมทั้งหมด',
    'Tahun {year} jadi yang terluas dengan {n} champion. Tiga champion terbanyak ({names}) mencakup {share} dari seluruh game.')
add('rc.timeline', '커리어 타임라인', 'Career timeline', 'キャリア年表', '生涯时间线', '生涯時間軸', 'Dòng thời gian sự nghiệp', 'Línea de carrera', 'Linha do tempo da carreira', 'ไทม์ไลน์อาชีพ', 'Linimasa karier')
add('rc.chartAria', '{name} 연도별 챔피언 폭과 연간 경기 수', '{name}: champion breadth and games by year',
    '{name} 年別チャンピオン数と年間試合数', '{name}逐年英雄数与比赛数', '{name}逐年英雄數與比賽數',
    '{name}: số tướng và số trận theo năm', '{name}: campeones y partidas por año', '{name}: campeões e partidas por ano',
    '{name}: จำนวนแชมเปียนและเกมรายปี', '{name}: jumlah champion dan game per tahun')
add('rc.legChamp', '연도별 챔피언 폭(종)', 'Champions per year', '年別チャンピオン数', '逐年英雄数', '逐年英雄數', 'Số tướng mỗi năm', 'Campeones por año', 'Campeões por ano', 'แชมเปียนรายปี', 'Champion per tahun')
add('rc.legGames', '연간 경기 수', 'Games per year', '年間試合数', '每年比赛数', '每年比賽數', 'Số trận mỗi năm', 'Partidas por año', 'Partidas por ano', 'เกมรายปี', 'Game per tahun')
add('rc.mostPicks', '모스트 픽', 'Most played', '最多ピック', '最多选择', '最多選擇', 'Nhiều nhất', 'Más jugados', 'Mais jogados', 'เล่นมากสุด', 'Paling sering')
add('rc.mostPicksSub', '통산 상위 · 픽 수 / 승률', 'top by picks / win rate', '通算上位 · ピック数 / 勝率', '生涯前列 · 场次 / 胜率', '生涯前列 · 場次 / 勝率', 'dẫn đầu · số trận / tỉ lệ thắng', 'más usados · partidas / winrate', 'mais usados · partidas / winrate', 'อันดับต้น · จำนวน / อัตราชนะ', 'teratas · jumlah / win rate')
add('rc.picksN', '{n}픽', '{n} picks', '{n}ピック', '{n}场', '{n}場', '{n} trận', '{n} partidas', '{n} partidas', '{n} เกม', '{n} game')
add('rc.moreN', '+ {n}종 더보기', '+{n} more', '他{n}体を見る', '再显示{n}个', '再顯示{n}個', 'Xem thêm {n}', 'Ver {n} más', 'Ver mais {n}', 'ดูเพิ่ม {n}', 'Lihat {n} lagi')
add('rc.collapse', '접기', 'Show less', '閉じる', '收起', '收合', 'Thu gọn', 'Mostrar menos', 'Mostrar menos', 'ย่อ', 'Tutup')
add('rc.src', '기록 Leaguepedia 공식 기록 · Data Dragon {dd} · 기준 {date}',
    'Data: Leaguepedia official records · Data Dragon {dd} · as of {date}',
    '記録 Leaguepedia 公式記録 · Data Dragon {dd} · 基準 {date}',
    '数据 Leaguepedia 官方记录 · Data Dragon {dd} · 截至 {date}',
    '數據 Leaguepedia 官方記錄 · Data Dragon {dd} · 截至 {date}',
    'Dữ liệu: Leaguepedia · Data Dragon {dd} · tính đến {date}',
    'Datos: Leaguepedia · Data Dragon {dd} · a {date}',
    'Dados: Leaguepedia · Data Dragon {dd} · em {date}',
    'ข้อมูล: Leaguepedia · Data Dragon {dd} · ณ {date}',
    'Data: Leaguepedia · Data Dragon {dd} · per {date}')
add('rc.cmpTitle', '5인 통산 비교', 'Career comparison', '5人通算比較', '五人如涯对比', '五人如涯對比', 'So sánh sự nghiệp', 'Comparativa de carrera', 'Comparativo de carreira', 'เทียบอาชีพ 5 คน', 'Bandingkan karier')
add('rc.cmpNote', '같은 눈금으로', 'same scale', '同じ目盛りで', '同一刻度', '同一刻度', 'cùng thang đo', 'misma escala', 'mesma escala', 'สเกลเดียวกัน', 'skala sama')
add('rc.cmpGames', '통산 경기', 'Career games', '通算試合', '生涯比赛', '生涯比賽', 'Trận sự nghiệp', 'Partidas', 'Partidas', 'เกมตลอดอาชีพ', 'Game karier')
add('rc.cmpWr', '통산 승률', 'Career win rate', '通算勝率', '生涯胜率', '生涯勝率', 'Tỉ lệ thắng', 'Winrate', 'Winrate', 'อัตราชนะ', 'Win rate')
add('rc.cmpUniq', '고유 챔피언', 'Unique champions', '使用チャンピオン', '使用英雄', '使用英雄', 'Tướng khác nhau', 'Campeones únicos', 'Campeões únicos', 'แชมเปียนที่ใช้', 'Champion unik')
add('rc.cmpFoot', '1군 공식전 기준 · 5인 합산 151종 / 2군 포함 154종', 'Tier-1 official games · 151 champions across five / 154 incl. academy',
    '1軍公式戦基準 · 5人合計151体 / 2軍含む154体', '一级联赛正式比赛 · 五人合计151个 / 含二级154个',
    '一級聯賽正式比賽 · 五人合計151個 / 含二級154個', 'Trận chính thức giải 1 · 151 tướng / 154 gồm đội 2',
    'Partidas oficiales de 1.ª división · 151 campeones / 154 con academia', 'Partidas oficiais da 1ª divisão · 151 campeões / 154 com academia',
    'เกม oficial ลีกหลัก · 151 แชมเปียน / 154 รวมทีมรอง', 'Game resmi tier-1 · 151 champion / 154 termasuk akademi')
add('rc.dexPct', '수집률', 'Collected', '収集率', '收集率', '收集率', 'Đã sưu tập', 'Colección', 'Coletado', 'เก็บได้', 'Terkumpul')
add('rc.kinds', '종', ' champs', '体', '个', '個', ' tướng', ' campeones', ' campeões', ' ตัว', ' champion')
add('rc.dexNoteAll', '5인 합산 {n}종 수집 · 아무도 안 깬 {miss}종은 미수집으로 남아 있어요',
    '{n} champions collected across five · {miss} never picked by anyone',
    '5人合計{n}体 · 誰も使っていない{miss}体は未収集',
    '五人合计{n}个 · 无人使用的{miss}个仍未收集',
    '五人合計{n}個 · 無人使用的{miss}個仍未收集',
    '5 người đã dùng {n} tướng · {miss} tướng chưa ai dùng',
    '{n} campeones entre los cinco · {miss} sin usar por nadie',
    '{n} campeões entre os cinco · {miss} nunca usados',
    'รวม 5 คนใช้ {n} แชมเปียน · {miss} ตัวยังไม่มีใครใช้',
    '{n} champion terkumpul · {miss} belum pernah dipakai')
add('rc.dexNotePlayer', '{name} 도감 · {total}종 중 {n}종 수집 · {miss}종 남음',
    "{name}'s dex · {n} of {total} collected · {miss} to go",
    '{name} 図鑑 · {total}体中{n}体 · 残り{miss}体',
    '{name}图鉴 · {total}个中{n}个 · 还剩{miss}个',
    '{name}圖鑑 · {total}個中{n}個 · 還剩{miss}個',
    'Bộ sưu tập {name} · {n}/{total} · còn {miss}',
    'Dex de {name} · {n} de {total} · faltan {miss}',
    'Dex de {name} · {n} de {total} · faltam {miss}',
    '図鑑ของ {name} · {n}/{total} · เหลือ {miss}',
    'Dex {name} · {n} dari {total} · sisa {miss}')
add('rc.light', '한 장 점등', 'Spotlight one', '1体スポット', '单英雄点亮', '單英雄點亮', 'Soi một tướng', 'Destacar uno', 'Destacar um', 'ส่องหนึ่งตัว', 'Sorot satu')
add('rc.lightSub', '챔피언 하나로 5인 비교', 'compare the five on one champion', '1体で5人を比較', '一个英雄对比五人', '一個英雄對比五人', 'so sánh 5 người qua một tướng', 'compara a los 5 con un campeón', 'compare os 5 em um campeão', 'เทียบ 5 คนด้วยแชมเปียนเดียว', 'bandingkan 5 dengan satu champion')
add('rc.lightOff', '미등장', 'Not played', '未使用', '未使用', '未使用', 'Chưa dùng', 'Sin uso', 'Sem uso', 'ยังไม่ใช้', 'Belum dipakai')
add('rc.lightSum', '{name} · {n}명 점등 · {games}경기 {wr}', '{name} · {n} players · {games} games {wr}', '{name} · {n}人 · {games}試合 {wr}', '{name} · {n}人 · {games}场 {wr}', '{name} · {n}人 · {games}場 {wr}', '{name} · {n} người · {games} trận {wr}', '{name} · {n} jugadores · {games} partidas {wr}', '{name} · {n} jogadores · {games} partidas {wr}', '{name} · {n} คน · {games} เกม {wr}', '{name} · {n} pemain · {games} game {wr}')
add('rc.collected', '수집한 챔피언', 'Collected champions', '収集したチャンピオン', '已收集英雄', '已收集英雄', 'Tướng đã dùng', 'Campeones usados', 'Campeões usados', 'แชมเปียนที่เก็บได้', 'Champion terkumpul')
add('rc.collectedSub', '많이 깬 순', 'most played first', '使用数の多い順', '按使用次数', '按使用次數', 'dùng nhiều trước', 'por uso', 'por uso', 'ใช้มากสุดก่อน', 'paling sering dulu')
add('rc.lock', '미수집', 'Locked', '未収集', '未收集', '未收集', 'Chưa có', 'Pendiente', 'Faltando', 'ยังไม่มี', 'Belum')
add('rc.lockTitle', '아직 안 깬 챔피언', 'Not played yet', 'まだ使っていない', '尚未使用的英雄', '尚未使用的英雄', 'Tướng chưa dùng', 'Sin usar aún', 'Ainda sem uso', 'แชมเปียนที่ยังไม่ใช้', 'Belum dipakai')
add('rc.lockSub', '{n}종', '{n} champs', '{n}体', '{n}个', '{n}個', '{n} tướng', '{n} campeones', '{n} campeões', '{n} ตัว', '{n} champion')
add('rc.lockSeeAll', '전체 {n}종 보기', 'See all {n}', '全{n}体を見る', '查看全部{n}个', '查看全部{n}個', 'Xem cả {n}', 'Ver los {n}', 'Ver todos os {n}', 'ดูทั้ง {n}', 'Lihat semua {n}')
add('rc.shareBtn', '도감 공유 카드 만들기', 'Make a dex share card', '図鑑共有カードを作る', '制作图鉴分享卡', '製作圖鑑分享卡', 'Tạo thẻ chia sẻ', 'Crear tarjeta', 'Criar cartão', 'สร้างการ์ดแชร์', 'Buat kartu bagikan')
add('rc.shareTitle', '도감 공유 카드', 'Dex share card', '図鑑共有カード', '图鉴分享卡', '圖鑑分享卡', 'Thẻ chia sẻ', 'Tarjeta del dex', 'Cartão do dex', 'การ์ดแชร์', 'Kartu bagikan')
add('rc.shareSave', '이미지 저장', 'Save image', '画像を保存', '保存图片', '儲存圖片', 'Lưu ảnh', 'Guardar imagen', 'Salvar imagem', 'บันทึกรูป', 'Simpan gambar')
add('rc.shareShare', '공유하기', 'Share', '共有', '分享', '分享', 'Chia sẻ', 'Compartir', 'Compartilhar', 'แชร์', 'Bagikan')
add('rc.shareClose', '닫기', 'Close', '閉じる', '关闭', '關閉', 'Đóng', 'Cerrar', 'Fechar', 'ปิด', 'Tutup')
add('rc.shareSaved', '이미지를 저장했어요', 'Image saved', '画像を保存しました', '图片已保存', '圖片已儲存', 'Đã lưu ảnh', 'Imagen guardada', 'Imagem salva', 'บันทึกรูปแล้ว', 'Gambar disimpan')
add('rc.shareFail', '이미지를 만들지 못했어요', "Couldn't create the image", '画像を作れませんでした', '无法生成图片', '無法產生圖片', 'Không tạo được ảnh', 'No se pudo crear la imagen', 'Não foi possível criar a imagem', 'สร้างรูปไม่สำเร็จ', 'Gagal membuat gambar')
add('rc.shareText', '딮기 시그널 · 챔피언 도감', 'DK SIGNAL · Champion Dex', 'DK SIGNAL · チャンピオン図鑑', 'DK SIGNAL · 英雄图鉴', 'DK SIGNAL · 英雄圖鑑', 'DK SIGNAL · Bộ sưu tập champion', 'DK SIGNAL · Dex de campeones', 'DK SIGNAL · Dex de campeões', 'DK SIGNAL · สารานุกรมแชมเปียน', 'DK SIGNAL · Dex champion')
add('rc.allShare', '5인 합산', 'All five', '5人合計', '五人合计', '五人合計', 'Tổng hợp 5 người', 'Los cinco', 'Todos os cinco', 'รวม 5 คน', 'Gabungan 5')
add('rc.shareSub', '프로 통산 챔피언 도감', 'pro career champion dex', 'プロ通算チャンピオン図鑑', '职业生涯英雄图鉴', '職業生涯英雄圖鑑', 'bộ sưu tập champion sự nghiệp', 'dex de campeones de carrera', 'dex de campeões da carreira', 'สารานุกรมแชมเปียนอาชีพ', 'dex champion karier')
add('rc.shareTop', '가장 많이 깬 {n}종', 'top {n} most played', '最多使用{n}体', '最常使用{n}个', '最常使用{n}個', '{n} tướng nhiều nhất', 'top {n} más usados', 'top {n} mais usados', '{n} ตัวที่ใช้มากสุด', '{n} champion teratas')
add('rc.birth', '생일', 'Birthday', '誕生日', '生日', '生日', 'Sinh nhật', 'Cumpleaños', 'Aniversário', 'วันเกิด', 'Ulang tahun')
add('rc.age', '만 {n}세', 'age {n}', '{n}歳', '{n}岁', '{n}歲', '{n} tuổi', '{n} años', '{n} anos', '{n} ปี', '{n} tahun')
add('rc.debut', '데뷔', 'Debut', 'デビュー', '出道', '出道', 'Ra mắt', 'Debut', 'Estreia', 'เปิดตัว', 'Debut')
add('rc.daysN', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}', 'D+{n}')
add('rc.careerGames', '통산 경기', 'Career games', '通算試合', '生涯比赛', '生涯比賽', 'Trận sự nghiệp', 'Partidas', 'Partidas', 'เกมตลอดอาชีพ', 'Game karier')
add('rc.recLine', '{g}경기 {w}승 {l}패', '{g} games · {w}W {l}L', '{g}試合 {w}勝 {l}敗', '{g}场 {w}胜 {l}负', '{g}場 {w}勝 {l}負', '{g} trận {w} thắng {l} thua', '{g} partidas · {w}V {l}D', '{g} partidas · {w}V {l}D', '{g} เกม {w} ชนะ {l} แพ้', '{g} game · {w}M {l}K')
add('rc.season2026', '2026 시즌', '2026 season', '2026シーズン', '2026赛季', '2026賽季', 'Mùa 2026', 'Temporada 2026', 'Temporada 2026', 'ซีซัน 2026', 'Musim 2026')
add('rc.roster2027', '2027 로스터', '2027 roster', '2027ロスター', '2027阵容', '2027陣容', 'Đội hình 2027', 'Plantilla 2027', 'Elenco 2027', 'โรสเตอร์ 2027', 'Roster 2027')
add('rc.dplus', 'DK', 'DK', 'DK', 'DK', 'DK', 'DK', 'DK', 'DK', 'DK', 'DK')
add('rc.seasonN', '{n}번째 시즌', 'season {n}', '{n}シーズン目', '第{n}个赛季', '第{n}個賽季', 'mùa thứ {n}', 'temporada {n}', 'temporada {n}', 'ซีซันที่ {n}', 'musim ke-{n}')
add('rc.booksN', '{n}권', '{n} books', '{n}冊', '{n}本', '{n}本', '{n} cuốn', '{n} libros', '{n} livros', '{n} เล่ม', '{n} buku')
add('rc.volN', '{n}번째 시즌', 'season {n}', '{n}シーズン目', '第{n}个赛季', '第{n}個賽季', 'mùa thứ {n}', 'temporada {n}', 'temporada {n}', 'ซีซันที่ {n}', 'musim ke-{n}')
add('rc.tier1', '1군', 'Tier 1', '1軍', '一级', '一級', 'Đội 1', 'Primera', 'Principal', 'ทีมหลัก', 'Tier 1')
add('rc.tier2', '2군', 'Academy', '2軍', '二级', '二級', 'Đội 2', 'Academia', 'Academia', 'ทีมรอง', 'Akademi')
add('rc.sigYear', '시그니처 1픽 · {name}', 'Signature pick · {name}', 'シグネチャー1ピック · {name}', '招牌英雄 · {name}', '招牌英雄 · {name}', 'Tướng tủ · {name}', 'Campeón insignia · {name}', 'Campeão símbolo · {name}', 'แชมเปียนประจำ · {name}', 'Champion andalan · {name}')
add('rc.sigYearSub', '{picks}픽 {wr} · 그 해 가장 많이 깬 카드', '{picks} picks, {wr} · most played that year', '{picks}ピック {wr} · その年最も使ったカード', '{picks}场 {wr} · 当年最常使用', '{picks}場 {wr} · 當年最常使用', '{picks} trận {wr} · dùng nhiều nhất năm đó', '{picks} partidas {wr} · el más usado ese año', '{picks} partidas {wr} · o mais usado no ano', '{picks} เกม {wr} · ใช้มากสุดในปีนั้น', '{picks} game {wr} · paling sering tahun itu')
add('rc.noRes', '이 해 대회 성적 기록이 없어요', 'No tournament results recorded for this year', 'この年の大会成績記録はありません', '这一年没有赛事成绩记录', '這一年沒有賽事成績記錄', 'Năm này chưa có thành tích giải', 'Sin resultados de torneos este año', 'Sem resultados de torneios neste ano', 'ปีนี้ไม่มีผลการแข่งขัน', 'Tidak ada hasil turnamen tahun ini')
add('rc.res', '{n} {g}경기 · {p}', '{n} · {g}g · {p}', '{n} {g}試合 · {p}', '{n} {g}场 · {p}', '{n} {g}場 · {p}', '{n} · {g} trận · {p}', '{n} · {g} partidas · {p}', '{n} · {g} partidas · {p}', '{n} · {g} เกม · {p}', '{n} · {g} game · {p}')
add('rc.widthTitle', '해마다 넓어진 챔피언 폭', 'Champion pool widened each year', '年ごとに広がるチャンピオン幅', '逐年拓宽的英雄池', '逐年拓寬的英雄池', 'Độ rộng tướng mở ra mỗi năm', 'El pool se amplía cada año', 'O pool amplia a cada ano', 'แชมเปียนกว้างขึ้นทุกปี', 'Koleksi champion meluas tiap tahun')
add('rc.allTitle', '5인 시즌 책장', 'Five-player season shelf', '5人シーズン本棚', '五人赛季书架', '五人賽季書架', 'Kệ mùa giải 5 người', 'Estante de los 5', 'Estante dos 5', 'ชั้นseason 5 คน', 'Rak musim 5 pemain')
add('rc.allSub', '5명 · {n}시즌', '5 players · {n} seasons', '5人 · {n}シーズン', '5人 · {n}个赛季', '5人 · {n}個賽季', '5 người · {n} mùa', '5 jugadores · {n} temporadas', '5 jogadores · {n} temporadas', '5 คน · {n} ซีซัน', '5 pemain · {n} musim')
add('rc.allFoot', '2026 시즌 소속과 2027 DK 로스터를 함께 적었어요. 2026 시즌에는 다섯이 서로 다른 팀에서 뛰었습니다.',
    '2026 teams and the 2027 DK roster are shown together. In 2026 all five played for different teams.',
    '2026シーズンの所属と2027 DKロスターを併記しています。2026は5人が別々のチームで戦いました。',
    '同时标注2026赛季所属与2027 DK阵容。2026赛季五人分别效力不同战队。',
    '同時標註2026賽季所屬與2027 DK陣容。2026賽季五人分別效力不同戰隊。',
    'Ghi cả đội 2026 và đội hình DK 2027. Mùa 2026 cả năm người chơi ở các đội khác nhau.',
    'Se muestran los equipos de 2026 y la plantilla DK 2027. En 2026 los cinco jugaron en equipos distintos.',
    'Mostra os times de 2026 e o elenco DK 2027. Em 2026 os cinco jogaram em times diferentes.',
    'แสดงทีมปี 2026 และโรสเตอร์ DK 2027 ควบคู่กัน ปี 2026 ทั้งห้าอยู่คนละทีม',
    'Tim 2026 dan roster DK 2027 ditampilkan bersama. Pada 2026 kelimanya bermain di tim berbeda.')
add('rc.allChart', '5인 합산 연간 경기 수', 'Combined games per year', '5人合算の年間試合数', '五人合计每年比赛数', '五人合計每年比賽數', 'Tổng trận mỗi năm của 5 người', 'Partidas combinadas por año', 'Partidas combinadas por ano', 'เกมรวมรายปีของ 5 คน', 'Total game per tahun')
add('rc.allBar', '5인 합산 경기', 'combined games', '5人合算試合', '五人合计比赛', '五人合計比賽', 'tổng trận 5 người', 'partidas combinadas', 'partidas combinadas', 'เกมรวม 5 คน', 'game gabungan')
add('rc.noData', '기록 데이터를 불러오지 못했어요', "Couldn't load the records data", '記録データを読み込めませんでした', '未能加载记录数据', '未能載入記錄數據', 'Không tải được dữ liệu', 'No se pudieron cargar los datos', 'Não foi possível carregar os dados', 'โหลดข้อมูลไม่สำเร็จ', 'Gagal memuat data')
add('rc.pl1', '1위', '1st', '1位', '第1', '第1', 'Hạng 1', '1.º', '1º', 'ที่ 1', 'Peringkat 1')
add('rc.pl2', '준우승', 'Runner-up', '準優勝', '亚军', '亞軍', 'Á quân', 'Subcampeón', 'Vice', 'รองชนะเลิศ', 'Runner-up')
add('rc.pl3', '3위', '3rd', '3位', '第3', '第3', 'Hạng 3', '3.º', '3º', 'ที่ 3', 'Peringkat 3')
add('rc.pl4', '4위', '4th', '4位', '第4', '第4', 'Hạng 4', '4.º', '4º', 'ที่ 4', 'Peringkat 4')
add('rc.plTop4', '4강', 'Top 4', '4強', '四强', '四強', 'Bán kết', 'Top 4', 'Top 4', 'รอบ 4', 'Top 4')
add('rc.plTop8', '8강', 'Top 8', '8強', '八强', '八強', 'Tứ kết', 'Top 8', 'Top 8', 'รอบ 8', 'Top 8')
add('rc.plQ', '진출', 'Qualified', '出場', '晋级', '晉級', 'Vượt vòng loại', 'Clasificado', 'Classificado', 'ผ่านเข้ารอบ', 'Lolos')

LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
obj = {lang: {k: v[i] for k, v in K.items()} for i, lang in enumerate(LANGS)}
js = json.dumps(obj, ensure_ascii=False, indent=2)

p = pathlib.Path(__file__).resolve().parent.parent / 'i18n.js'
s = p.read_text()
anchor = '  function setLang(code, opts) {'
assert anchor in s
block = ('  /* v3.59.0 — 기록실 3화면(통산 리포트 · 챔피언 도감 · 시즌 책장) · 5인 고유 컬러 */\n'
         '  var V359 = ' + js + ';\n'
         '  Object.keys(V359).forEach(function (code) {\n'
         '    if (!DICT[code]) return;\n'
         '    Object.keys(V359[code]).forEach(function (k) { DICT[code][k] = V359[code][k]; });\n'
         '  });\n\n')
s = s.replace(anchor, block + anchor, 1)
p.write_text(s)
print('inserted', len(K), 'keys x', len(LANGS))
