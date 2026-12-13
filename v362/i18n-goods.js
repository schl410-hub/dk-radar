/* v3.62.1 — 🛍️ 굿즈 오픈런(games/goods.html) 내부 UI 문구 10개국어
 *  · 한국어 원문을 그대로 키로 씁니다(HTML·JS 를 고치지 않아도 되도록).
 *  · i18n.js 뒤에 실리고, 화면에 그려지는 텍스트 노드를 그 언어로 바꿔 줍니다.
 *  · 나중에 새 문구가 생기면 아래 표에 한 줄만 더하면 됩니다. */
(function (global) {
  'use strict';
  var LANGS = ["en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"];
  var T = {
    "26 시즌 굿즈": ["26 Season Goods", "26シーズングッズ", "26赛季周边", "26賽季周邊", "Đồ mùa 26", "Merch temporada 26", "Produtos temporada 26", "สินค้าซีซัน 26", "Merch musim 26"],
    "DK SHOP · 오픈런 연습": ["DK SHOP · Drop practice", "DK SHOP · 開店ダッシュ練習", "DK SHOP · 抢购练习", "DK SHOP · 搶購練習", "DK SHOP · Luyện săn ngày mở bán", "DK SHOP · Práctica de lanzamiento", "DK SHOP · Treino de lançamento", "DK SHOP · ฝึกซื้อวันเปิดขาย", "DK SHOP · Latihan hari peluncuran"],
    "SHOP · 오픈런 연습": ["SHOP · Drop practice", "SHOP · 開店ダッシュ練習", "SHOP · 抢购练习", "SHOP · 搶購練習", "SHOP · Luyện săn hàng", "SHOP · Práctica", "SHOP · Treino", "SHOP · ฝึกซื้อ", "SHOP · Latihan"],
    "SHOP · 연습": ["SHOP · Practice", "SHOP · 練習", "SHOP · 练习", "SHOP · 練習", "SHOP · Luyện tập", "SHOP · Práctica", "SHOP · Treino", "SHOP · ฝึกซ้อม", "SHOP · Latihan"],
    "DK GOODS RACE · 연습": ["DK GOODS RACE · Practice", "DK GOODS RACE · 練習", "DK GOODS RACE · 练习", "DK GOODS RACE · 練習", "DK GOODS RACE · Luyện tập", "DK GOODS RACE · Práctica", "DK GOODS RACE · Treino", "DK GOODS RACE · ฝึกซ้อม", "DK GOODS RACE · Latihan"],
    "초": ["s", "秒", "秒", "秒", "giây", "s", "s", "วิ", "dtk"],
    "원": ["KRW", "ウォン", "韩元", "韓元", "KRW", "KRW", "KRW", "วอน", "KRW"],
    "새로고침": ["Refresh", "更新", "刷新", "重新整理", "Làm mới", "Actualizar", "Atualizar", "รีเฟรช", "Muat ulang"],
    "뒤로": ["Back", "戻る", "返回", "返回", "Quay lại", "Atrás", "Voltar", "ย้อนกลับ", "Kembali"],
    "닫기": ["Close", "閉じる", "关闭", "關閉", "Đóng", "Cerrar", "Fechar", "ปิด", "Tutup"],
    "취소": ["Cancel", "キャンセル", "取消", "取消", "Hủy", "Cancelar", "Cancelar", "ยกเลิก", "Batal"],
    "삭제": ["Remove", "削除", "删除", "刪除", "Xóa", "Quitar", "Remover", "ลบ", "Hapus"],
    "변경": ["Change", "変更", "更改", "更改", "Đổi", "Cambiar", "Alterar", "เปลี่ยน", "Ubah"],
    "장바구니": ["Cart", "カート", "购物车", "購物車", "Giỏ hàng", "Carrito", "Carrinho", "ตะกร้า", "Keranjang"],
    "상품": ["Items", "商品", "商品", "商品", "Sản phẩm", "Productos", "Produtos", "สินค้า", "Produk"],
    "상품 상세": ["Item detail", "商品詳細", "商品详情", "商品詳情", "Chi tiết sản phẩm", "Detalle", "Detalhes", "รายละเอียดสินค้า", "Detail produk"],
    "상품금액": ["Items", "商品金額", "商品金额", "商品金額", "Tiền hàng", "Artículos", "Itens", "ค่าสินค้า", "Harga barang"],
    "할인": ["Discount", "割引", "优惠", "折扣", "Giảm giá", "Descuento", "Desconto", "ส่วนลด", "Diskon"],
    "총 결제금액": ["Total", "支払総額", "支付总额", "付款總額", "Tổng thanh toán", "Total a pagar", "Total a pagar", "ยอดชำระรวม", "Total bayar"],
    "배송비": ["Shipping", "送料", "运费", "運費", "Phí ship", "Envío", "Frete", "ค่าส่ง", "Ongkir"],
    "무료": ["Free", "無料", "免费", "免費", "Miễn phí", "Gratis", "Grátis", "ฟรี", "Gratis"],
    "배송지": ["Address", "配送先", "收货地址", "收貨地址", "Địa chỉ", "Dirección", "Endereço", "ที่อยู่", "Alamat"],
    "기본 배송지": ["Default address", "既定の配送先", "默认地址", "預設地址", "Địa chỉ mặc định", "Dirección predeterminada", "Endereço padrão", "ที่อยู่หลัก", "Alamat utama"],
    "기본 선택됨": ["Default selected", "既定を選択", "已选默认", "已選預設", "Đã chọn mặc định", "Opción por defecto", "Opção padrão", "เลือกค่าเริ่มต้น", "Dipilih default"],
    "결제수단": ["Payment", "支払い方法", "支付方式", "付款方式", "Thanh toán", "Pago", "Pagamento", "วิธีชำระเงิน", "Pembayaran"],
    "신용·체크카드": ["Card", "クレカ・デビット", "信用卡·借记卡", "信用卡·簽帳卡", "Thẻ", "Tarjeta", "Cartão", "บัตรเครดิต/เดบิต", "Kartu"],
    "휴대폰 결제": ["Carrier billing", "携帯決済", "手机支付", "手機付款", "Trả qua điện thoại", "Pago móvil", "Pagamento por celular", "ชำระผ่านมือถือ", "Tagihan operator"],
    "약관 동의": ["Terms", "規約同意", "同意条款", "同意條款", "Điều khoản", "Términos", "Termos", "ยอมรับข้อกำหนด", "Persetujuan"],
    "필수 2개": ["2 required", "必須2個", "必选2项", "必選2項", "2 mục bắt buộc", "2 obligatorios", "2 obrigatórios", "จำเป็น 2 ข้อ", "2 wajib"],
    "(필수)": ["(required)", "（必須）", "（必选）", "（必選）", "(bắt buộc)", "(obligatorio)", "(obrigatório)", "(จำเป็น)", "(wajib)"],
    "주문할 상품·가격·옵션·배송지를 확인했어요": ["Checked item, price, options and address", "商品・価格・オプション・配送先を確認しました", "已确认商品、价格、选项和地址", "已確認商品、價格、選項與地址", "Đã kiểm tra hàng, giá, tùy chọn, địa chỉ", "Revisé artículo, precio, opciones y dirección", "Conferi item, preço, opções e endereço", "ตรวจสอบสินค้า ราคา ตัวเลือก ที่อยู่แล้ว", "Sudah cek barang, harga, opsi, alamat"],
    "개인정보 수집·이용 및 결제대행 위탁에 동의해요": ["Agree to privacy and payment processing", "個人情報の利用と決済代行委託に同意します", "同意收集使用个人信息及支付代理委托", "同意蒐集使用個資及付款代理委託", "Đồng ý dữ liệu cá nhân và ủy thác thanh toán", "Acepto privacidad y procesamiento de pago", "Concordo com privacidade e processamento de pagamento", "ยินยอมข้อมูลส่วนบุคคลและมอบหมายชำระเงิน", "Setuju privasi dan pemrosesan pembayaran"],
    "약관에 동의해 주세요": ["Please accept the terms", "規約に同意してください", "请先同意条款", "請先同意條款", "Hãy đồng ý điều khoản", "Acepta los términos", "Aceite os termos", "กรุณายอมรับข้อกำหนด", "Setujui ketentuan dulu"],
    "주문서": ["Order", "注文書", "订单", "訂單", "Đặt hàng", "Pedido", "Pedido", "ใบสั่งซื้อ", "Pesanan"],
    "결제": ["Pay", "決済", "付款", "付款", "Thanh toán", "Pago", "Pagamento", "ชำระเงิน", "Bayar"],
    "완료": ["Done", "完了", "完成", "完成", "Xong", "Listo", "Concluído", "เสร็จ", "Selesai"],
    "주문 / 결제": ["Order / Pay", "注文・決済", "订单·付款", "訂單·付款", "Đặt hàng · Thanh toán", "Pedido / Pago", "Pedido / Pagamento", "สั่งซื้อ · ชำระเงิน", "Pesan / Bayar"],
    "주문하기": ["Order", "注文する", "下单", "下單", "Đặt hàng", "Pedir", "Pedir", "สั่งซื้อ", "Pesan"],
    "결제하기": ["Pay", "支払う", "支付", "付款", "Thanh toán", "Pagar", "Pagar", "ชำระเงิน", "Bayar"],
    "체크아웃 · 연습": ["Checkout · Practice", "チェックアウト · 練習", "结算 · 练习", "結帳 · 練習", "Thanh toán · Luyện tập", "Pago · Práctica", "Checkout · Treino", "ชำระเงิน · ฝึกซ้อม", "Checkout · Latihan"],
    "구매 결과": ["Result", "購入結果", "购买结果", "購買結果", "Kết quả", "Resultado", "Resultado", "ผลการซื้อ", "Hasil"],
    "구매 완료": ["Purchased", "購入完了", "购买成功", "購買成功", "Mua thành công", "Comprado", "Comprado", "ซื้อสำเร็จ", "Berhasil"],
    "구매 실패 · 품절": ["Failed · sold out", "失敗 · 完売", "失败 · 售罄", "失敗 · 售罄", "Thất bại · hết hàng", "Falló · agotado", "Falhou · esgotado", "ไม่สำเร็จ · หมด", "Gagal · habis"],
    "구매 실패 · 자동 취소": ["Failed · auto-canceled", "失敗 · 自動キャンセル", "失败 · 自动取消", "失敗 · 自動取消", "Thất bại · tự hủy", "Falló · cancelado", "Falhou · cancelado", "ไม่สำเร็จ · ยกเลิกอัตโนมัติ", "Gagal · batal otomatis"],
    "결제 직전 품절 · 자동 취소": ["Sold out before payment · canceled", "決済直前に完売 · 自動キャンセル", "付款前售罄 · 自动取消", "付款前售罄 · 自動取消", "Hết hàng trước khi trả tiền · tự hủy", "Agotado antes de pagar · cancelado", "Esgotou antes do pagamento · cancelado", "หมดก่อนชำระ · ยกเลิกอัตโนมัติ", "Habis sebelum bayar · batal"],
    "결제 및 재고 확인 중...": ["Checking payment and stock...", "決済と在庫を確認中...", "正在确认付款和库存...", "正在確認付款與庫存...", "Đang kiểm tra thanh toán và tồn kho...", "Comprobando pago y stock...", "Verificando pagamento e estoque...", "กำลังตรวจสอบการชำระและสต็อก...", "Mengecek pembayaran dan stok..."],
    "주문 확정 중...": ["Confirming your order...", "注文を確定中...", "正在确认订单...", "正在確認訂單...", "Đang xác nhận đơn...", "Confirmando tu pedido...", "Confirmando seu pedido...", "กำลังยืนยันคำสั่งซื้อ...", "Mengonfirmasi pesanan..."],
    "연습용 배송지 · 실제 주소가 아니에요": ["Practice address · not real", "練習用の配送先 · 実際の住所ではありません", "练习用地址 · 不是真实地址", "練習用地址 · 不是真實地址", "Địa chỉ luyện tập · không thật", "Dirección de práctica · no real", "Endereço de treino · não é real", "ที่อยู่ฝึกซ้อม · ไม่ใช่ที่อยู่จริง", "Alamat latihan · bukan alamat asli"],
    "연습용 회사 배송지 · 실제 주소가 아니에요": ["Practice office address · not real", "練習用の会社配送先 · 実際の住所ではありません", "练习用公司地址 · 不是真实地址", "練習用公司地址 · 不是真實地址", "Địa chỉ công ty luyện tập · không thật", "Dirección de oficina de práctica · no real", "Endereço comercial de treino · não é real", "ที่อยู่ที่ทำงานฝึกซ้อม · ไม่ใช่ที่อยู่จริง", "Alamat kantor latihan · bukan asli"],
    "연습용 주소예요. 실제 배송은 일어나지 않아요.": ["Practice address. No real delivery.", "練習用の住所です。実際の配送はありません。", "练习用地址，不会真实配送。", "練習用地址，不會真實配送。", "Địa chỉ luyện tập. Không giao hàng thật.", "Dirección de práctica. Sin envío real.", "Endereço de treino. Sem entrega real.", "ที่อยู่ฝึกซ้อม ไม่มีการจัดส่งจริง", "Alamat latihan. Tanpa pengiriman nyata."],
    "연습": ["Practice", "練習", "练习", "練習", "Luyện tập", "Práctica", "Treino", "ฝึกซ้อม", "Latihan"],
    "실전": ["Real", "実戦", "实战", "實戰", "Thực chiến", "Real", "Real", "ของจริง", "Nyata"],
    "지옥": ["Hell", "地獄", "地狱", "地獄", "Địa ngục", "Infierno", "Inferno", "นรก", "Neraka"],
    "숫자로 확인": ["Numbers shown", "数字表示", "显示数字", "顯示數字", "Hiện số", "Con números", "Com números", "แสดงตัวเลข", "Tampil angka"],
    "80~90% 성공": ["80–90% success rate", "成功率80～90%", "成功率80~90%", "成功率80~90%", "Thắng 80–90%", "80–90% éxito", "80–90% sucesso", "สำเร็จ 80–90%", "Sukses 80–90%"],
    "3단계 표시": ["3-step reveal", "3段階表示", "三阶段显示", "三階段顯示", "Hiện 3 bước", "3 pasos", "3 etapas", "แสดง 3 ขั้น", "Tampil 3 tahap"],
    "2번 중 1번": ["1 in 2", "2回に1回", "两次中一次", "兩次中一次", "1 trong 2", "1 de 2", "1 em 2", "1 ใน 2", "1 dari 2"],
    "초 단위 품절": ["Sells out in seconds", "秒で完売", "秒级售罄", "秒級售罄", "Hết trong vài giây", "Agotado en segundos", "Esgota em segundos", "หมดในไม่กี่วินาที", "Habis dalam detik"],
    "5~15% 성공": ["5–15% win", "成功率5～15%", "成功率5~15%", "成功率5~15%", "Thắng 5–15%", "5–15% éxito", "5–15% sucesso", "สำเร็จ 5–15%", "Sukses 5–15%"],
    "🎁 오픈 첫 3일 · 난이도 완화 중": ["🎁 First 3 days · difficulty eased", "🎁 オープン初3日 · 難易度ゆるめ", "🎁 开售前3天 · 难度放宽", "🎁 開賣前3天 · 難度放寬", "🎁 3 ngày đầu · giảm độ khó", "🎁 Primeros 3 días · más fácil", "🎁 Primeiros 3 dias · mais fácil", "🎁 3 วันแรก · ผ่อนความยาก", "🎁 3 hari pertama · lebih mudah"],
    "난이도 선택": ["Choose difficulty", "難易度を選択", "选择难度", "選擇難度", "Chọn độ khó", "Elegir dificultad", "Escolher dificuldade", "เลือกความยาก", "Pilih tingkat"],
    "🎯 목표": ["🎯 Goal", "🎯 目標", "🎯 目标", "🎯 目標", "🎯 Mục tiêu", "🎯 Objetivo", "🎯 Alvo", "🎯 เป้าหมาย", "🎯 Target"],
    "🎯 목표 조합": ["🎯 Target combo", "🎯 目標の組み合わせ", "🎯 目标组合", "🎯 目標組合", "🎯 Combo mục tiêu", "🎯 Combo objetivo", "🎯 Combo alvo", "🎯 ชุดเป้าหมาย", "🎯 Kombinasi target"],
    "연습 모드 · 정각 오픈런 시뮬레이션": ["Practice mode · top-of-the-hour drop simulation", "練習モード · 定刻開店ダッシュのシミュレーション", "练习模式 · 整点开售模拟", "練習模式 · 整點開賣模擬", "Chế độ luyện tập · mô phỏng săn hàng đúng giờ", "Modo práctica · simulación de lanzamiento en punto", "Modo treino · simulação de lançamento na hora exata", "โหมดฝึกซ้อม · จำลองการแย่งซื้อตอนเปิดร้าน", "Mode latihan · simulasi peluncuran tepat jam"],
    "오픈런 전에 오늘 잡을 조합을 정해두세요": ["Pick the combo you'll aim for before the drop", "開店ダッシュ前に今日狙う組み合わせを決めておきましょう", "开售前先定好今天要抢的组合", "開賣前先定好今天要搶的組合", "Chọn combo bạn sẽ săn trước giờ mở bán", "Elige el combo que buscarás antes del lanzamiento", "Escolha o combo que vai tentar antes do lançamento", "เลือกชุดที่จะซื้อก่อนเวลาเปิดขาย", "Pilih kombinasi incaran sebelum peluncuran"],
    "🎲 랜덤 목표": ["🎲 Random goal", "🎲 ランダム目標", "🎲 随机目标", "🎲 隨機目標", "🎲 Mục tiêu ngẫu nhiên", "🎲 Objetivo aleatorio", "🎲 Alvo aleatório", "🎲 สุ่มเป้าหมาย", "🎲 Target acak"],
    "마킹": ["Marking", "マーキング", "印号", "印號", "In tên", "Serigrafía", "Nome", "สกรีนชื่อ", "Sablon nama"],
    "사이즈": ["Size", "サイズ", "尺码", "尺寸", "Cỡ", "Talla", "Tamanho", "ไซซ์", "Ukuran"],
    "선착순 300개 한정 오픈런": ["First 300 only · drop practice", "先着300個限定開店ダッシュ", "限量300件 · 抢购开售", "限量300件 · 搶購開賣", "Giới hạn 300 · săn ngày mở bán", "Solo 300 · lanzamiento", "Só 300 · lançamento", "จำกัด 300 ชิ้น", "Hanya 300 unit"],
    "4초 센 뒤 정각에 [🔄 새로고침]을 눌러요": ["Count 4 seconds, then tap [🔄 Refresh] on the hour", "4秒数えて定刻に[🔄 更新]を押します", "数4秒，整点时按[🔄 刷新]", "數4秒，整點時按[🔄 重新整理]", "Đếm 4 giây rồi bấm [🔄 Làm mới] đúng giờ", "Cuenta 4 segundos y pulsa [🔄 Actualizar] en punto", "Conte 4 segundos e toque em [🔄 Atualizar] na hora", "นับ 4 วินาที แล้วกด [🔄 รีเฟรช] ตรงเวลา", "Hitung 4 detik lalu tekan [🔄 Muat ulang] tepat waktu"],
    "상품별 300개 한정 · 사이즈별 재고로 나뉘어 있어요": ["300 per item · split across sizes", "商品ごと300個限定 · サイズ別在庫", "每款限量300件 · 按尺码分库存", "每款限量300件 · 依尺寸分庫存", "300 mỗi món · chia theo cỡ", "300 por artículo · por talla", "300 por item · por tamanho", "300 ต่อชิ้น · แยกตามไซซ์", "300 per item · dibagi per ukuran"],
    "오픈 대기 중": ["Waiting for the drop", "開店待ち", "等待开售", "等待開賣", "Chờ mở bán", "Esperando el lanzamiento", "Aguardando o lançamento", "รอเปิดขาย", "Menunggu peluncuran"],
    "연습용 가상 화면이에요. 실제 결제·배송은 일어나지 않고, 재고·순위는 연습용 가상 데이터예요.": ["Practice screen only. No real payment or shipping; stock and ranks are simulated.", "練習用の仮想画面です。実際の決済・配送は行われず、在庫・順位は練習用データです。", "这是练习用虚拟画面。不会真实付款和配送，库存和排名都是练习数据。", "這是練習用虛擬畫面。不會真實付款和配送，庫存與排名都是練習資料。", "Màn hình luyện tập. Không thanh toán hay giao hàng thật; tồn kho và thứ hạng là mô phỏng.", "Pantalla de práctica. Sin pago ni envío reales; el stock y el ranking son simulados.", "Tela de treino. Sem pagamento nem entrega reais; estoque e ranking são simulados.", "หน้าจอจำลองสำหรับฝึกซ้อม ไม่มีการชำระเงินหรือจัดส่งจริง สต็อกและอันดับเป็นข้อมูลจำลอง", "Layar latihan. Tanpa pembayaran atau pengiriman nyata; stok dan peringkat hanya simulasi."],
    "연습 모드 · 실제 결제는 일어나지 않아요": ["Practice mode · no real payment", "練習モード · 実際の決済はありません", "练习模式 · 不会真实付款", "練習模式 · 不會真實付款", "Chế độ luyện tập · không thanh toán thật", "Modo práctica · sin pago real", "Modo treino · sem pagamento real", "โหมดฝึกซ้อม · ไม่มีการชำระเงินจริง", "Mode latihan · tanpa pembayaran nyata"],
    "선착순 300": ["First 300", "先着300", "前300名", "前300名", "300 suất đầu tiên", "Primeros 300", "Primeiros 300", "300 คนแรก", "300 tercepat"],
    "총 300개 한정 · 사이즈별 재고": ["300 limited · stock by size", "300個限定 · サイズ別在庫", "限量300件 · 分尺码库存", "限量300件 · 分尺寸庫存", "300 suất · tồn theo cỡ", "300 limitadas · stock por talla", "300 limitadas · estoque por tamanho", "จำกัด 300 · สต็อกตามไซซ์", "300 terbatas · stok per ukuran"],
    "선수 마킹·사이즈는 [구매하기]를 누르면 나오는 옵션 창에서 골라요": ["Pick marking and size in the option sheet after tapping [Buy]", "選手マーキングとサイズは[購入]で出るオプションで選びます", "印号和尺码在点[购买]后弹出的选项里选", "印號與尺寸在點[購買]後彈出的選項裡選", "Chọn in tên và cỡ trong bảng hiện ra khi bấm [Mua]", "Elige serigrafía y talla en las opciones al pulsar [Comprar]", "Escolha nome e tamanho nas opções ao tocar em [Comprar]", "เลือกสกรีนชื่อและไซซ์ในหน้าตัวเลือกหลังกด [ซื้อ]", "Pilih sablon dan ukuran di panel opsi setelah menekan [Beli]"],
    "옵션·수량은 [구매하기]를 누르면 나오는 옵션 창에서 골라요": ["Pick options and quantity in the sheet after tapping [Buy]", "オプションと数量は[購入]で出る画面で選びます", "选项和数量在点[购买]后弹出的窗口里选", "選項與數量在點[購買]後彈出的視窗裡選", "Chọn tùy chọn và số lượng trong bảng sau khi bấm [Mua]", "Elige opciones y cantidad al pulsar [Comprar]", "Escolha opções e quantidade ao tocar em [Comprar]", "เลือกตัวเลือกและจำนวนหลังกด [ซื้อ]", "Pilih opsi dan jumlah setelah menekan [Beli]"],
    "출고": ["Shipping", "発送", "发货", "出貨", "Giao hàng", "Envío", "Envio", "จัดส่ง", "Pengiriman"],
    "12/12(토)부터 순차": ["From 12/12 (Sat), in order", "12/12(土)から順次", "12/12(六)起陆续", "12/12(六)起陸續", "từ 12/12 (T7) lần lượt", "desde el 12/12 (sáb), por orden", "a partir de 12/12 (sáb), em ordem", "ตั้งแต่ 12/12 (ส.) ตามลำดับ", "mulai 12/12 (Sab), bertahap"],
    "교환·반품": ["Returns", "交換・返品", "换货退货", "換貨退貨", "Đổi trả", "Cambios", "Trocas", "เปลี่ยนคืน", "Tukar/retur"],
    "수령 후 7일 이내": ["Within 7 days", "受け取り後7日以内", "收货后7天内", "收貨後7天內", "Trong 7 ngày sau khi nhận", "En 7 días", "Em 7 dias", "ภายใน 7 วันหลังรับ", "Dalam 7 hari"],
    "구매 제한": ["Limit", "購入制限", "限购", "限購", "Giới hạn mua", "Límite", "Limite", "จำกัดการซื้อ", "Batas beli"],
    "판매예정": ["Coming soon", "販売予定", "即将开售", "即將開賣", "Sắp mở bán", "Próximamente", "Em breve", "เร็ว ๆ นี้", "Segera dibuka"],
    "구매가능": ["Available", "購入可能", "可购买", "可購買", "Có thể mua", "Disponible", "Disponível", "ซื้อได้เลย", "Tersedia"],
    "구매하기": ["Buy", "購入", "购买", "購買", "Mua", "Comprar", "Comprar", "ซื้อ", "Beli"],
    "바로 구매": ["Buy now", "今すぐ購入", "立即购买", "立即購買", "Mua ngay", "Comprar ya", "Comprar agora", "ซื้อเลย", "Beli sekarang"],
    "장바구니에 담았어요": ["Added to cart", "カートに入れました", "已加入购物车", "已加入購物車", "Đã thêm vào giỏ", "Añadido al carrito", "Adicionado ao carrinho", "เพิ่มลงตะกร้าแล้ว", "Masuk keranjang"],
    "품절": ["Sold out", "完売", "售罄", "售罄", "Hết hàng", "Agotado", "Esgotado", "หมด", "Habis"],
    "품절임박": ["Almost gone", "残りわずか", "即将售罄", "即將售罄", "Sắp hết", "Casi agotado", "Quase esgotado", "ใกล้หมด", "Hampir habis"],
    "한정": ["Limited", "限定", "限量", "限量", "Giới hạn", "Limitado", "Limitado", "จำกัด", "Terbatas"],
    "신상": ["New", "新作", "新品", "新品", "Mới", "Nuevo", "Novo", "ใหม่", "Baru"],
    "인기": ["Popular", "人気", "热门", "熱門", "Hot", "Popular", "Popular", "ยอดนิยม", "Populer"],
    "품절 · 방금 마감": ["Sold out · just closed", "完売 · たった今", "售罄 · 刚刚结束", "售罄 · 剛剛結束", "Hết hàng · vừa đóng", "Agotado · recién", "Esgotado · agora", "หมด · เพิ่งปิด", "Habis · baru saja"],
    "품절 · 그래도 보기": ["Sold out · view anyway", "完売 · それでも見る", "售罄 · 仍要查看", "售罄 · 仍要查看", "Hết hàng · vẫn xem", "Agotado · ver igual", "Esgotado · ver mesmo assim", "หมด · ยังดู", "Habis · tetap lihat"],
    "품절임박 · 구매하기": ["Almost gone · buy", "残りわずか · 購入", "即将售罄 · 购买", "即將售罄 · 購買", "Sắp hết · mua", "Casi agotado · comprar", "Quase esgotado · comprar", "ใกล้หมด · ซื้อ", "Hampir habis · beli"],
    "성공": ["Success", "成功", "成功", "成功", "Thành công", "Éxito", "Sucesso", "สำเร็จ", "Berhasil"],
    "실패": ["Fail", "失敗", "失败", "失敗", "Thất bại", "Fallo", "Falha", "ไม่สำเร็จ", "Gagal"],
    "경과": ["Elapsed", "経過", "用时", "用時", "Thời gian", "Tiempo", "Tempo", "เวลาที่ใช้", "Waktu"],
    "측정 안 함": ["Not measured", "計測なし", "不测量", "不測量", "Không đo", "Sin medir", "Não medido", "ไม่วัด", "Tidak diukur"],
    "완벽": ["Perfect", "完璧", "完美", "完美", "Hoàn hảo", "Perfecto", "Perfeito", "สมบูรณ์แบบ", "Sempurna"],
    "좋음": ["Good", "良い", "很好", "很好", "Tốt", "Bien", "Bom", "ดี", "Bagus"],
    "보통": ["Okay", "普通", "一般", "一般", "Tạm", "Normal", "Normal", "ปานกลาง", "Cukup"],
    "조금 늦음": ["A bit late", "少し遅い", "稍慢", "稍慢", "Hơi chậm", "Algo tarde", "Um pouco tarde", "ช้าไปนิด", "Agak lambat"],
    "늦음": ["Late", "遅い", "慢", "慢", "Chậm", "Tarde", "Tarde", "ช้า", "Lambat"],
    "놓침": ["Missed", "逃した", "错过", "錯過", "Bỏ lỡ", "Fallado", "Perdido", "พลาด", "Terlewat"],
    "오픈런은 0.1초 차이로 갈려요. 다시 도전해서 내 기록을 줄여 보세요.": ["Drops are decided by 0.1s. Try again and beat your record.", "開店ダッシュは0.1秒で決まります。もう一度挑戦して記録を縮めましょう。", "抢购就差0.1秒。再挑战一次，刷新你的记录。", "搶購就差0.1秒。再挑戰一次，刷新你的紀錄。", "Săn hàng quyết định trong 0,1 giây. Thử lại để phá kỷ lục.", "El lanzamiento se decide en 0,1 s. Inténtalo otra vez y mejora tu récord.", "O lançamento é decidido em 0,1 s. Tente de novo e bata seu recorde.", "การแย่งซื้อตัดสินที่ 0.1 วินาที ลองอีกครั้งเพื่อทำสถิติใหม่", "Perebutan ditentukan 0,1 detik. Coba lagi dan pecahkan rekor."],
    "상품 목록 불러오는 중...": ["Loading items...", "商品を読み込み中...", "正在加载商品...", "正在載入商品...", "Đang tải sản phẩm...", "Cargando artículos...", "Carregando itens...", "กำลังโหลดสินค้า...", "Memuat produk..."],
    "목록을 불러오는 중이에요": ["Loading the list", "リストを読み込み中です", "正在加载列表", "正在載入清單", "Đang tải danh sách", "Cargando la lista", "Carregando a lista", "กำลังโหลดรายการ", "Memuat daftar"],
    "상품 목록을 불러오고 있어요 · 조금만 기다려 주세요": ["Loading items · please wait", "商品を読み込み中 · 少々お待ちください", "正在加载商品 · 请稍候", "正在載入商品 · 請稍候", "Đang tải sản phẩm · chờ chút", "Cargando artículos · espera", "Carregando itens · aguarde", "กำลังโหลดสินค้า · โปรดรอ", "Memuat produk · tunggu sebentar"],
    "다시 불러오는 중": ["Reloading", "再読み込み中", "重新加载中", "重新載入中", "Đang tải lại", "Recargando", "Recarregando", "กำลังโหลดใหม่", "Memuat ulang"],
    "새로고침 중": ["Refreshing", "更新中", "刷新中", "重新整理中", "Đang làm mới", "Actualizando", "Atualizando", "กำลังรีเฟรช", "Memuat ulang"],
    "새로고침 완료 · 재고를 다시 확인했어요": ["Refreshed · stock checked", "更新完了 · 在庫を確認しました", "已刷新 · 已重新确认库存", "已重新整理 · 已重新確認庫存", "Đã làm mới · đã kiểm tra kho", "Actualizado · stock revisado", "Atualizado · estoque conferido", "รีเฟรชแล้ว · ตรวจสต็อกแล้ว", "Dimuat ulang · stok dicek"],
    "새로고침 완료 · 아직 판매예정이에요": ["Refreshed · still coming soon", "更新完了 · まだ販売予定です", "已刷新 · 仍未开售", "已重新整理 · 仍未開賣", "Đã làm mới · vẫn chưa mở bán", "Actualizado · aún próximamente", "Atualizado · ainda em breve", "รีเฟรชแล้ว · ยังไม่เปิดขาย", "Dimuat ulang · belum dibuka"],
    "새로고침 완료 · 지금은 취소분이 없어요": ["Refreshed · no canceled stock now", "更新完了 · 今はキャンセル分なし", "已刷新 · 暂时没有取消库存", "已重新整理 · 目前沒有取消庫存", "Đã làm mới · chưa có hàng hủy", "Actualizado · sin cancelaciones", "Atualizado · sem cancelamentos", "รีเฟรชแล้ว · ยังไม่มีของยกเลิก", "Dimuat ulang · belum ada stok batal"],
    "새로고침 완료 · 최신 재고로 갱신했어요": ["Refreshed · latest stock", "更新完了 · 最新在庫に更新", "已刷新 · 已更新为最新库存", "已重新整理 · 已更新為最新庫存", "Đã làm mới · tồn kho mới nhất", "Actualizado · stock más reciente", "Atualizado · estoque mais recente", "รีเฟรชแล้ว · อัปเดตสต็อกล่าสุด", "Dimuat ulang · stok terbaru"],
    "아직 오픈 전이에요": ["Not open yet", "まだオープン前です", "还没开售", "還沒開賣", "Chưa mở bán", "Aún no abre", "Ainda não abriu", "ยังไม่เปิด", "Belum dibuka"],
    "곧 열려요": ["Opening soon", "まもなくオープン", "即将开售", "即將開賣", "Sắp mở", "Abre pronto", "Abre em breve", "ใกล้เปิดแล้ว", "Segera buka"],
    "취소표": ["Restocked items", "キャンセル分", "回流库存", "回流庫存", "Hàng hủy hoàn lại", "Unidades repuestas", "Unidades repostas", "ของที่คืนกลับมา", "Stok kembali"],
    "수량 풀림": ["Stock released", "在庫が戻る", "放出库存", "放出庫存", "Nhả hàng", "Stock liberado", "Estoque liberado", "คืนสต็อก", "Stok rilis"],
    "접기 ▴": ["Collapse ▴", "閉じる ▴", "收起 ▴", "收合 ▴", "Thu gọn ▴", "Plegar ▴", "Recolher ▴", "ย่อ ▴", "Ciutkan ▴"],
    "변경 ▾": ["Change ▾", "変更 ▾", "更改 ▾", "更改 ▾", "Thay đổi ▾", "Cambiar ▾", "Alterar ▾", "เปลี่ยน ▾", "Ubah ▾"],
    "옵션": ["Option", "オプション", "选项", "選項", "Tùy chọn", "Opción", "Opção", "ตัวเลือก", "Opsi"],
    "당겨서 새로고침": ["Pull to refresh", "引いて更新", "下拉刷新", "下拉重新整理", "Kéo để làm mới", "Desliza para actualizar", "Puxe para atualizar", "ดึงเพื่อรีเฟรช", "Tarik untuk muat ulang"],
    "놓으면 새로고침": ["Release to refresh", "離して更新", "松开刷新", "放開重新整理", "Thả để làm mới", "Suelta para actualizar", "Solte para atualizar", "ปล่อยเพื่อรีเฟรช", "Lepas untuk muat ulang"],
    "내 목표": ["My goal", "マイ目標", "我的目标", "我的目標", "Mục tiêu của tôi", "Mi objetivo", "Meu alvo", "เป้าหมายของฉัน", "Target saya"],
    "지금": ["now", "いま", "现在", "現在", "nay", "ahora", "agora", "ตอนนี้", "sekarang"],
    "이 함께 기다리고 있어요": ["waiting with you", "が一緒に待っています", "正在一起等待", "正在一起等待", "đang chờ cùng bạn", "esperando contigo", "aguardando com você", "กำลังรอพร้อมคุณ", "menunggu bersamamu"],
    "바로 오픈": ["Open now", "すぐ開く", "立即开售", "立即開賣", "Mở ngay", "Abrir ya", "Abrir agora", "เปิดเลย", "Buka sekarang"],
    "4초 카운트다운": ["4-second countdown", "4秒カウントダウン", "4秒倒计时", "4秒倒數", "Đếm ngược 4 giây", "Cuenta atrás de 4 s", "Contagem de 4 s", "นับถอยหลัง 4 วินาที", "Hitung mundur 4 detik"],
    "연습 모드 첫 도전 · 상품별 300개 한정 · 정각 반응 기록도 남아요": ["First practice run · 300 per item · reaction time is recorded", "練習モード初挑戦 · 商品ごと300個 · 定刻の反応も記録", "练习模式首次挑战 · 每款300件 · 记录整点反应", "練習模式首次挑戰 · 每款300件 · 記錄整點反應", "Lần đầu luyện tập · 300 mỗi món · có ghi phản xạ", "Primera práctica · 300 por artículo · se mide tu reacción", "Primeiro treino · 300 por item · reação é medida", "ฝึกครั้งแรก · 300 ต่อชิ้น · บันทึกปฏิกิริยา", "Latihan pertama · 300 per item · reaksi dicatat"],
    "숫자 힌트 · 천천히 풀림 · 성공률 80~90%": ["Number hints · slow reveal · 80–90% success rate", "数字ヒント · ゆっくり解放 · 成功率80～90%", "数字提示 · 缓慢放出 · 成功率80~90%", "數字提示 · 緩慢放出 · 成功率80~90%", "Gợi ý số · nhả chậm · thắng 80–90%", "Pistas numéricas · lento · 80–90% éxito", "Dicas numéricas · devagar · 80–90% sucesso", "ใบ้ตัวเลข · ค่อย ๆ ปล่อย · สำเร็จ 80–90%", "Petunjuk angka · pelan · sukses 80–90%"],
    "분산 오픈 · 결제 지연 · 성공률 40~50%": ["Staggered open · slow pay · 40–50% win", "分散オープン · 決済遅延 · 成功率40～50%", "分批开售 · 付款延迟 · 成功率40~50%", "分批開賣 · 付款延遲 · 成功率40~50%", "Mở rải rác · thanh toán chậm · thắng 40–50%", "Apertura escalonada · pago lento · 40–50% éxito", "Abertura escalonada · pagamento lento · 40–50% sucesso", "เปิดเป็นช่วง · ชำระช้า · สำเร็จ 40–50%", "Buka bertahap · bayar lambat · sukses 40–50%"],
    "늦은 오픈 · 초 단위 품절 · 성공률 5~15%": ["Late open · sold out in seconds · 5–15% win", "遅いオープン · 秒で完売 · 成功率5～15%", "延迟开售 · 秒级售罄 · 成功率5~15%", "延遲開賣 · 秒級售罄 · 成功率5~15%", "Mở muộn · hết trong giây · thắng 5–15%", "Apertura tardía · agotado en segundos · 5–15% éxito", "Abertura tardia · esgota em segundos · 5–15% sucesso", "เปิดช้า · หมดในไม่กี่วินาที · สำเร็จ 5–15%", "Buka telat · habis dalam detik · sukses 5–15%"],
    "딮붕이": ["Ddipbongi", "ディプブンイ", "迪普邦伊", "迪普邦伊", "Ddipbongi", "Ddipbongi", "Ddipbongi", "Ddipbongi", "Ddipbongi"],
    "딮붕이 무드등": ["Ddipbongi Mood Light", "ディプブンイ ムードライト", "迪普邦伊 氛围灯", "迪普邦伊 氛圍燈", "Đèn ngủ Ddipbongi", "Lámpara Ddipbongi", "Luminária Ddipbongi", "โคมไฟ Ddipbongi", "Lampu Ddipbongi"],
    "딮붕이 왕부채": ["Ddipbongi Giant Fan", "ディプブンイ 大うちわ", "迪普邦伊 大团扇", "迪普邦伊 大團扇", "Quạt lớn Ddipbongi", "Abanico Ddipbongi", "Leque Ddipbongi", "พัดใหญ่ Ddipbongi", "Kipas Ddipbongi"],
    "딮붕이 왕부채 (딮채)": ["Ddipbongi Giant Fan (Ddipchae)", "ディプブンイ 大うちわ（ディプチェ）", "迪普邦伊 大团扇（迪普彩）", "迪普邦伊 大團扇（迪普彩）", "Quạt lớn Ddipbongi (Ddipchae)", "Abanico Ddipbongi (Ddipchae)", "Leque Ddipbongi (Ddipchae)", "พัดใหญ่ Ddipbongi (Ddipchae)", "Kipas Ddipbongi (Ddipchae)"],
    "딮끼 인형": ["Ddipki Plush", "ディプキ ぬいぐるみ", "迪普基 玩偶", "迪普基 玩偶", "Gấu bông Ddipki", "Peluche Ddipki", "Pelúcia Ddipki", "ตุ๊กตา Ddipki", "Boneka Ddipki"],
    "26 시즌 자켓": ["26 Season Jacket", "26シーズンジャケット", "26赛季夹克", "26賽季外套", "Áo khoác mùa 26", "Chaqueta temporada 26", "Jaqueta temporada 26", "แจ็กเก็ตซีซัน 26", "Jaket musim 26"],
    "26 시즌 유니폼": ["26 Season Jersey", "26シーズンユニフォーム", "26赛季队服", "26賽季隊服", "Áo đấu mùa 26", "Camiseta temporada 26", "Camisa temporada 26", "ยูนิฟอร์มซีซัน 26", "Jersey musim 26"],
    "월즈 자켓": ["Worlds Jacket", "ワールズ ジャケット", "世界赛夹克", "世界賽外套", "Áo khoác Worlds", "Chaqueta Worlds", "Jaqueta Worlds", "แจ็กเก็ต Worlds", "Jaket Worlds"],
    "웜화이트": ["Warm white", "ウォームホワイト", "暖白", "暖白", "Trắng ấm", "Blanco cálido", "Branco quente", "ขาวอุ่น", "Putih hangat"],
    "민트그린": ["Mint green", "ミントグリーン", "薄荷绿", "薄荷綠", "Xanh mint", "Verde menta", "Verde menta", "มินต์กรีน", "Hijau mint"],
    "A형": ["Type A", "Aタイプ", "A款", "A款", "Loại A", "Tipo A", "Tipo A", "แบบ A", "Tipe A"],
    "B형": ["Type B", "Bタイプ", "B款", "B款", "Loại B", "Tipo B", "Tipo B", "แบบ B", "Tipe B"],
    "선택안함": ["No preference", "選択なし", "不选择", "不選擇", "Không chọn", "Sin preferencia", "Sem preferência", "ไม่เลือก", "Tanpa preferensi"],
    "도란": ["Doran", "ドラン", "Doran", "Doran", "Doran", "Doran", "Doran", "Doran", "Doran"],
    "카나비": ["Kanavi", "カナビ", "Kanavi", "Kanavi", "Kanavi", "Kanavi", "Kanavi", "Kanavi", "Kanavi"],
    "쇼메이커": ["ShowMaker", "ショーメイカー", "ShowMaker", "ShowMaker", "ShowMaker", "ShowMaker", "ShowMaker", "ShowMaker", "ShowMaker"],
    "스매쉬": ["Smash", "スマッシュ", "Smash", "Smash", "Smash", "Smash", "Smash", "Smash", "Smash"],
    "딜라이트": ["Delight", "ディライト", "Delight", "Delight", "Delight", "Delight", "Delight", "Delight", "Delight"],
    /* ================= v4.5 다중 목표 · 단일 상품 · 서버 랭킹 ================= */
    "＋ 목표에 담기": ["＋ Add goal", "＋ 目標を追加", "＋ 添加目标", "＋ 新增目標", "＋ Thêm mục tiêu", "＋ Añadir objetivo", "＋ Adicionar alvo", "＋ เพิ่มเป้าหมาย", "＋ Tambah target"],
    "목표에서 뺐어요": ["Goal removed", "目標を外しました", "已移除目标", "已移除目標", "Đã bỏ mục tiêu", "Objetivo quitado", "Alvo removido", "เอาเป้าหมายออกแล้ว", "Target dihapus"],
    "목표는 3개까지 담을 수 있어요": ["You can add up to 3 goals", "目標は3つまで追加できます", "最多可添加3个目标", "最多可新增3個目標", "Tối đa 3 mục tiêu", "Hasta 3 objetivos", "Até 3 alvos", "เพิ่มได้สูงสุด 3 เป้าหมาย", "Maksimal 3 target"],
    "목표는 최소 1개는 필요해요": ["Keep at least 1 goal", "目標は最低1つ必要です", "至少需要1个目标", "至少需要1個目標", "Cần ít nhất 1 mục tiêu", "Necesitas 1 objetivo", "Precisa de 1 alvo", "ต้องมีอย่างน้อย 1 เป้าหมาย", "Minimal 1 target"],
    "목표에 담았어요": ["Goal added", "目標に追加しました", "已加入目标", "已加入目標", "Đã thêm mục tiêu", "Objetivo añadido", "Alvo adicionado", "เพิ่มเป้าหมายแล้ว", "Target ditambahkan"],
    "단일 상품": ["Single item", "単品商品", "单品", "單品", "Một loại", "Artículo único", "Item único", "สินค้าเดี่ยว", "Item tunggal"],
    "단일 상품 · 1개": ["Single item · 1", "単品 · 1点", "单品 · 1件", "單品 · 1件", "Một loại · 1", "Artículo único · 1", "Item único · 1", "สินค้าเดี่ยว · 1", "Item tunggal · 1"],
    "옵션 없이 바로 주문하는 단일 상품이에요": ["Single item — order without options", "オプションなしの単品商品です", "这是无需选项的单品", "這是無需選項的單品", "Sản phẩm đơn — không có tùy chọn", "Artículo único sin opciones", "Item único sem opções", "สินค้าเดี่ยว ไม่มีตัวเลือก", "Item tunggal tanpa opsi"],
    "단일 상품이에요 · 수량만 골라 주세요": ["Single item · just pick a quantity", "単品商品です · 数量だけ選んでください", "单品商品 · 只需选择数量", "單品商品 · 只需選數量", "Sản phẩm đơn · chỉ chọn số lượng", "Artículo único · elige cantidad", "Item único · escolha a quantidade", "สินค้าเดี่ยว · เลือกแค่จำนวน", "Item tunggal · pilih jumlah"],
    "옵션 없이 바로 주문해요 · 수량은 [구매하기]에서 골라요": ["Orders directly, no options · pick quantity in [Buy]", "オプションなしで注文 · 数量は[購入]で", "无需选项直接下单 · 数量在[购买]里选", "無需選項直接下單 · 數量在[購買]裡選", "Đặt ngay, không tùy chọn · chọn số lượng ở [Mua]", "Compra directa sin opciones · cantidad en [Comprar]", "Compra direta sem opções · quantidade em [Comprar]", "สั่งได้เลย ไม่มีตัวเลือก · เลือกจำนวนที่ [ซื้อ]", "Langsung pesan tanpa opsi · jumlah di [Beli]"],
    "총 300개 한정 · 단일 상품": ["300 limited · single item", "300個限定 · 単品", "限量300件 · 单品", "限量300件 · 單品", "300 suất · một loại", "300 limitadas · artículo único", "300 limitadas · item único", "จำกัด 300 · สินค้าเดี่ยว", "300 terbatas · item tunggal"],
    "수량 선택": ["Choose quantity", "数量を選択", "选择数量", "選擇數量", "Chọn số lượng", "Elegir cantidad", "Escolher quantidade", "เลือกจำนวน", "Pilih jumlah"],
    "수량": ["Qty", "数量", "数量", "數量", "SL", "Cant.", "Qtd.", "จำนวน", "Jml"],
    "선택한 옵션": ["Selected option", "選択したオプション", "已选选项", "已選選項", "Tùy chọn đã chọn", "Opción elegida", "Opção escolhida", "ตัวเลือกที่เลือก", "Opsi dipilih"],
    "딮붕이 왕부채 (딮채)": ["Ddipbongi Giant Fan", "ディプブンイ 大うちわ", "迪普邦伊 大团扇", "迪普邦伊 大團扇", "Quạt lớn Ddipbongi", "Abanico Ddipbongi", "Leque Ddipbongi", "พัดใหญ่ Ddipbongi", "Kipas Ddipbongi"],
    "🏆 굿즈 오픈런 랭킹": ["🏆 Goods drop ranking", "🏆 グッズダッシュランキング", "🏆 周边抢购排行", "🏆 周邊搶購排行", "🏆 Bảng xếp hạng săn hàng", "🏆 Ranking de lanzamiento", "🏆 Ranking de lançamento", "🏆 อันดับการซื้อ", "🏆 Peringkat peluncuran"],
    "이번 주": ["This week", "今週", "本周", "本週", "Tuần này", "Esta semana", "Esta semana", "สัปดาห์นี้", "Minggu ini"],
    "아직 이 모드 기록이 없어요": ["No records in this mode yet", "このモードの記録はまだありません", "这个模式还没有记录", "這個模式還沒有紀錄", "Chưa có kỷ lục ở chế độ này", "Aún no hay récords en este modo", "Ainda sem recordes neste modo", "ยังไม่มีสถิติในโหมดนี้", "Belum ada rekor di mode ini"],
    "아직 이 모드 기록이 없어요 · 첫 기록을 남겨 보세요": ["No records in this mode yet · set the first one", "このモードの記録はまだ · 最初の記録を作ろう", "这个模式还没有记录 · 来创造第一个吧", "這個模式還沒有紀錄 · 來創造第一個吧", "Chưa có kỷ lục · hãy lập kỷ lục đầu tiên", "Sin récords aún · consigue el primero", "Sem recordes · faça o primeiro", "ยังไม่มีสถิติ · มาสร้างคนแรกกัน", "Belum ada rekor · jadilah yang pertama"],
    "랭킹을 불러오는 중…": ["Loading ranking…", "ランキングを読み込み中…", "正在加载排行…", "正在載入排行…", "Đang tải bảng xếp hạng…", "Cargando ranking…", "Carregando ranking…", "กำลังโหลดอันดับ…", "Memuat peringkat…"],
    "목표 달성!": ["Goal secured!", "目標達成！", "达成目标！", "達成目標！", "Đạt mục tiêu!", "¡Objetivo logrado!", "Objetivo alcançado!", "ถึงเป้าหมาย!", "Target tercapai!"],
    "차선 구매 성공": ["Bought a fallback", "次善の購入成功", "备选购买成功", "備選購買成功", "Mua phương án dự phòng", "Compra alternativa", "Compra alternativa", "ซื้อตัวเลือกสำรอง", "Beli alternatif"],
    "목표와 달랐지만 재고 확보에 성공했어요": ["Not your goal, but you got stock", "目標とは違いますが確保できました", "和目标不同，但成功买到", "和目標不同，但成功買到", "Khác mục tiêu nhưng đã mua được", "No era el objetivo, pero lo lograste", "Não era o alvo, mas conseguiu", "ไม่ตรงเป้า แต่ซื้อได้", "Bukan target, tapi dapat"],
    "목표 상품이 아닌 차선으로 잡았어요": ["You got a different item instead", "目標商品ではなく次善で確保", "没买到目标商品，选了备选", "沒買到目標商品，選了備選", "Mua món khác thay thế", "Compraste otro artículo", "Comprou outro item", "ได้สินค้าอื่นแทน", "Dapat item lain"],
    "목표 상품이 아닌 옷·굿즈를 담았어요": ["You added clothes/goods that weren't the goal", "目標以外の服・グッズを購入", "买了目标以外的服饰/周边", "買了目標以外的服飾/周邊", "Mua áo/đồ khác mục tiêu", "Compraste ropa/merch fuera del objetivo", "Comprou roupa/merch fora do alvo", "ซื้อเสื้อผ้า/สินค้าที่ไม่ใช่เป้า", "Beli baju/merch di luar target"],
    "목표와 다른 조합이에요": ["Not the combo you planned", "目標と違う組み合わせです", "和目标组合不同", "和目標組合不同", "Khác combo mục tiêu", "No es el combo planeado", "Não é o combo planejado", "ไม่ใช่ชุดที่ตั้งไว้", "Bukan kombinasi target"],
    "오픈 전에 정한 조합 그대로 잡았어요": ["Exactly the combo you set before the drop", "開店前に決めた組み合わせを確保", "正是开售前定好的组合", "正是開賣前定好的組合", "Đúng combo đã đặt trước giờ mở", "Exacto el combo que elegiste", "Exatamente o combo escolhido", "ตรงตามชุดที่ตั้งไว้", "Persis kombinasi yang dipilih"],
    /* ===== v3.66.0 — [🛍️ 굿즈샵 | 🏆 랭킹] 서브탭 · 랭킹 2줄 · 1인 구매 수량 확인 ===== */
    "굿즈샵": ["Goods shop", "グッズショップ", "周边商店", "周邊商店", "Cửa hàng", "Tienda", "Loja", "ร้านสินค้า", "Toko"],
    "랭킹": ["Ranking", "ランキング", "排行", "排行", "Xếp hạng", "Ranking", "Ranking", "อันดับ", "Peringkat"],
    "굿즈 화면 선택": ["Choose goods view", "グッズ画面を選択", "选择周边页面", "選擇周邊頁面", "Chọn màn hình", "Elegir vista", "Escolher tela", "เลือกหน้าจอ", "Pilih tampilan"],
    "굿즈샵으로": ["To the shop", "グッズショップへ", "去周边商店", "去周邊商店", "Về cửa hàng", "A la tienda", "Para a loja", "ไปที่ร้านค้า", "Ke toko"],
    "1인 구매 수량 확인": ["Confirm quantity per person", "1人あたりの購入数を確認", "确认每人购买数量", "確認每人購買數量", "Xác nhận số lượng mỗi người", "Confirmar cantidad por persona", "Confirmar quantidade por pessoa", "ยืนยันจำนวนต่อคน", "Konfirmasi jumlah per orang"],
    "내 최고": ["My best", "自己ベスト", "我的最佳", "我的最佳", "Kỷ lục của tôi", "Mi mejor", "Meu melhor", "สถิติของฉัน", "Terbaik saya"],
    "매주 월요일 00:00 초기화": ["Resets every Monday 00:00 (KST)", "毎週月曜 00:00 リセット", "每周一 00:00 重置", "每週一 00:00 重置", "Đặt lại mỗi thứ Hai 00:00", "Se reinicia los lunes a las 00:00", "Zera toda segunda às 00:00", "รีเซ็ตทุกวันจันทร์ 00:00", "Reset setiap Senin 00:00"],
    "1인 구매 수량 확인을 눌러 주세요": ["Tap 'Confirm quantity per person'", "「1人あたりの購入数を確認」を押してください", "请点「确认每人购买数量」", "請點「確認每人購買數量」", "Hãy nhấn 'Xác nhận số lượng'", "Pulsa 'Confirmar cantidad'", "Toque em 'Confirmar quantidade'", "กด 'ยืนยันจำนวนต่อคน'", "Ketuk 'Konfirmasi jumlah'"],
    "수량 · 구매 확인": ["Quantity · confirm", "数量 · 購入確認", "数量 · 购买确认", "數量 · 購買確認", "Số lượng · xác nhận", "Cantidad · confirmar", "Quantidade · confirmar", "จำนวน · ยืนยัน", "Jumlah · konfirmasi"],
  };
  var P = [
    [
      "잔여 ",
      " / ",
      [
        "Stock {a} / {b}",
        "残り {a} / {b}",
        "剩余 {a} / {b}",
        "剩餘 {a} / {b}",
        "Còn {a} / {b}",
        "Quedan {a} / {b}",
        "Restam {a} / {b}",
        "เหลือ {a} / {b}",
        "Sisa {a} / {b}"
      ]
    ],
    [
      "선착순 ",
      "",
      [
        "First {a}",
        "先着{a}",
        "限量{a}",
        "限量{a}",
        "{a} suất",
        "Solo {a}",
        "Só {a}",
        "จำกัด {a}",
        "Hanya {a}"
      ]
    ],
    [
      "총 ",
      "개 한정 · 사이즈별 재고",
      [
        "{a} limited · by size",
        "{a}個限定 · サイズ別在庫",
        "限量{a}件 · 分尺码库存",
        "限量{a}件 · 分尺寸庫存",
        "{a} suất · tồn theo cỡ",
        "{a} limitadas · stock por talla",
        "{a} limitadas · estoque por tamanho",
        "จำกัด {a} · สต็อกตามไซซ์",
        "{a} terbatas · per ukuran"
      ]
    ],
    [
      "1인 ",
      "개",
      [
        "{a} per person",
        "1人{a}点",
        "每人{a}件",
        "每人{a}件",
        "{a} mỗi người",
        "{a} por persona",
        "{a} por pessoa",
        "{a} ชิ้น/คน",
        "{a} per orang"
      ]
    ]
  ];

  var lang = '';
  try { lang = new URLSearchParams(location.search).get('lang') || ''; } catch (e) {}
  if (!lang) { try { lang = (global.I18N && global.I18N.lang) || ''; } catch (e) {} }
  var ix = LANGS.indexOf(lang);
  if (ix < 0) return;                     /* 한국어(ko)면 아무것도 하지 않습니다 */

  var MAP = {};
  Object.keys(T).forEach(function (k) { MAP[k] = T[k][ix]; });

  function tr(s, depth) {
    var t = s.trim();
    if (!t) return null;
    if (MAP[t]) return MAP[t];
    var m;
    /* '· 문구' — 앞의 가운뎃점을 살리고 뒤 문구만 번역 */
    if (t.charAt(0) === '·' && !(depth > 0)) { var r0 = tr(t.replace(/^·\s*/, ''), 1); if (r0) return '· ' + r0; }
    /* '🎯 상품 · 마킹 · 사이즈' — 조각마다 번역해서 다시 붙임 */
    if (t.indexOf('🎯 ') === 0 && !(depth > 0)) {
      var parts = t.slice(3).split(' · ');
      var any = false;
      parts = parts.map(function (x) { var y = MAP[x]; if (y) any = true; return y || x; });
      if (any) return '🎯 ' + parts.join(' · ');
    }
    /* ===== v4.5 다중 목표 · 랭킹 숫자 문구 ===== */
    if ((m = /^목표 (\d+)개 모두 담았어요!$/.exec(t))) {
      return ({ en:'All {n} goals secured!', ja:'目標{n}個すべて確保！', zh:'{n}个目标全部拿到！', tw:'{n}個目標全部拿到！', vi:'Đủ {n} mục tiêu!', es:'¡{n} objetivos logrados!', pt:'{n} alvos garantidos!', th:'ได้ครบ {n} เป้าหมาย!', id:'{n} target semua dapat!' }[lang] || 'All {n} goals').replace('{n}', m[1]);
    }
    if ((m = /^목표 (\d+)개 중 (\d+)개 달성$/.exec(t))) {
      return ({ en:'{b} of {a} goals', ja:'目標{a}個中{b}個達成', zh:'{a}个目标中拿到{b}个', tw:'{a}個目標中拿到{b}個', vi:'{b}/{a} mục tiêu', es:'{b} de {a} objetivos', pt:'{b} de {a} alvos', th:'ได้ {b} จาก {a} เป้าหมาย', id:'{b} dari {a} target' }[lang] || '{b}/{a}').replace('{a}', m[1]).replace('{b}', m[2]);
    }
    if ((m = /^총 ([\d,]+)판 · 성공 ([\d,]+)판$/.exec(t))) {
      return ({ en:'{a} plays · {b} wins', ja:'{a}プレイ · {b}成功', zh:'{a}局 · 成功{b}次', tw:'{a}局 · 成功{b}次', vi:'{a} ván · {b} thắng', es:'{a} partidas · {b} éxitos', pt:'{a} jogos · {b} vitórias', th:'{a} รอบ · สำเร็จ {b}', id:'{a} main · {b} menang' }[lang] || '{a} · {b}').replace('{a}', m[1]).replace('{b}', m[2]);
    }
    if ((m = /^(.+) ([\d,]+)판 · 성공률 ([\d.]+)%$/.exec(t)) && MAP[m[1]]) {
      return ({ en:'{m} {a} · {r}% win', ja:'{m} {a}回 · 成功率{r}%', zh:'{m} {a}局 · 成功率{r}%', tw:'{m} {a}局 · 成功率{r}%', vi:'{m} {a} ván · thắng {r}%', es:'{m} {a} · {r}% éxito', pt:'{m} {a} · {r}% sucesso', th:'{m} {a} รอบ · สำเร็จ {r}%', id:'{m} {a} · {r}% sukses' }[lang] || '{m} {a} · {r}%').replace('{m}', MAP[m[1]]).replace('{a}', m[2]).replace('{r}', m[3]);
    }
    if ((m = /^이번 주 (.+)$/.exec(t))) {
      return ({ en:'Week {a}', ja:'今週 {a}', zh:'本周 {a}', tw:'本週 {a}', vi:'Tuần {a}', es:'Semana {a}', pt:'Semana {a}', th:'สัปดาห์ {a}', id:'Minggu {a}' }[lang] || 'Week {a}').replace('{a}', m[1]);
    }
    /* v3.66.0 — 단일 상품의 '지금 N개 · 1인 최대 M개' 확인 줄 */
    if ((m = /^지금 (\d+)개 · 1인 최대 (\d+)개$/.exec(t))) {
      return ({ en:'Now {a} · max {b} per person', ja:'今{a}点 · 1人最大{b}点', zh:'当前 {a} 件 · 每人最多 {b} 件', tw:'目前 {a} 件 · 每人最多 {b} 件', vi:'Hiện {a} · tối đa {b}/người', es:'Ahora {a} · máx. {b} por persona', pt:'Agora {a} · máx. {b} por pessoa', th:'ตอนนี้ {a} ชิ้น · สูงสุด {b}/คน', id:'Sekarang {a} · maks {b}/orang' }[lang] || '{a} · {b}').replace('{a}', m[1]).replace('{b}', m[2]);
    }
    if ((m = /^🎲 랜덤 목표 · (.+)$/.exec(t))) {
      var rnd = tr(m[1], 1) || m[1];
      return ({ en:'🎲 Random goal · ', ja:'🎲 ランダム目標 · ', zh:'🎲 随机目标 · ', tw:'🎲 隨機目標 · ', vi:'🎲 Mục tiêu ngẫu nhiên · ', es:'🎲 Objetivo aleatorio · ', pt:'🎲 Alvo aleatório · ', th:'🎲 สุ่มเป้าหมาย · ', id:'🎲 Target acak · ' }[lang] || '🎲 ') + rnd;
    }
    if ((m = /^목표에 담았어요 · (.+)$/.exec(t))) {
      var addMsg = tr(m[1], 1) || m[1];
      return (MAP['목표에 담았어요'] || 'Goal added') + ' · ' + addMsg;
    }
    if ((m = /^(.+) 모드로 바꿨어요$/.exec(t)) && MAP[m[1]]) {
      return ({ en:'Switched to {m} mode', ja:'{m}モードに切り替えました', zh:'已切换到{m}模式', tw:'已切換到{m}模式', vi:'Đã chuyển chế độ {m}', es:'Cambiado a modo {m}', pt:'Mudou para modo {m}', th:'เปลี่ยนเป็นโหมด {m}', id:'Beralih ke mode {m}' }[lang] || '{m}').replace('{m}', MAP[m[1]]);
    }
    /* 'A + B' 여러 목표 */
    if (t.indexOf(' + ') > -1 && !(depth > 0)) {
      var plus = t.split(' + ').map(function (x) { return tr(x, 1) || x; });
      return plus.join(' + ');
    }
    /* '상품 · 마킹 · 사이즈' 조각 번역 */
    if (t.indexOf(' · ') > -1 && !(depth > 0)) {
      var seg = t.split(' · '), segAny = false;
      seg = seg.map(function (x) { var y = MAP[x]; if (y) { segAny = true; return y; } return x; });
      if (segAny) return seg.join(' · ');
    }
    /* '{난이도} 모드' */
    if ((m = /^(.+) 모드$/.exec(t)) && MAP[m[1]]) {
      return MAP[m[1]] + ({en:' mode',ja:'モード',zh:'模式',tw:'模式',vi:'',es:'',pt:'',th:'',id:''}[lang] || '');
    }
    if ((m = /^(.+) 모드 준비됐어요 · 화면을 당기거나 \[🔄\]로 새로고침$/.exec(t)) && MAP[m[1]]) {
      return ({en:'{m} mode ready · pull down or tap [🔄] to refresh',
               ja:'{m}モード準備OK · 引くか[🔄]で更新',
               zh:'{m}模式已就绪 · 下拉或按[🔄]刷新',
               tw:'{m}模式已就緒 · 下拉或按[🔄]重新整理',
               vi:'Chế độ {m} sẵn sàng · kéo xuống hoặc bấm [🔄]',
               es:'Modo {m} listo · desliza o pulsa [🔄]',
               pt:'Modo {m} pronto · puxe ou toque em [🔄]',
               th:'โหมด {m} พร้อม · ดึงหรือกด [🔄]',
               id:'Mode {m} siap · tarik atau tekan [🔄]'}[lang] || '{m} mode ready').replace('{m}', MAP[m[1]]);
    }
    if ((m = /^잔여 ([\d,]+)$/.exec(t))) {
      return ({en:'Stock {n}',ja:'残り {n}',zh:'剩余 {n}',tw:'剩餘 {n}',vi:'Còn {n}',es:'Quedan {n}',pt:'Restam {n}',th:'เหลือ {n}',id:'Sisa {n}'}[lang] || 'Stock {n}').replace('{n}', m[1]);
    }
    if ((m = /^([\d,]+)명$/.exec(t))) {
      return ({en:'{n} fans',ja:'{n}人',zh:'{n}人',tw:'{n}人',vi:'{n} người',es:'{n}',pt:'{n}',th:'{n} คน',id:'{n}'}[lang] || '{n}').replace('{n}', m[1]);
    }
    if ((m = /^([\d,]+)초 카운트다운$/.exec(t))) {
      return ({en:'{n}-second countdown',ja:'{n}秒カウントダウン',zh:'{n}秒倒计时',tw:'{n}秒倒數',vi:'Đếm ngược {n} giây',es:'Cuenta atrás de {n} s',pt:'Contagem de {n} s',th:'นับถอยหลัง {n} วินาที',id:'Hitung mundur {n} detik'}[lang] || '{n}s countdown').replace('{n}', m[1]);
    }
    /* 숫자가 낀 문장 */
    if ((m = /^잔여 (\d[\d,]*) \/ (\d[\d,]*)$/.exec(t))) {
      return P[0][2][ix].replace('{a}', m[1]).replace('{b}', m[2]);
    }
    if ((m = /^선착순 (\d[\d,]*)$/.exec(t))) return P[1][2][ix].replace('{a}', m[1]);
    if ((m = /^총 (\d[\d,]*)개 한정 · 사이즈별 재고$/.exec(t))) return P[2][2][ix].replace('{a}', m[1]);
    if ((m = /^1인 (\d[\d,]*)개$/.exec(t))) return P[3][2][ix].replace('{a}', m[1]);
    if ((m = /^외 (\d[\d,]*)건$/.exec(t))) return ({en:'+{n} more',ja:'他{n}件',zh:'另{n}件',tw:'另{n}件',vi:'{n} mục khác',es:'+{n} más',pt:'+{n}',th:'อีก {n}',id:'{n} lainnya'}[lang] || '+{n}').replace('{n}', m[1]);
    if ((m = /^최대 (\d[\d,]*)개$/.exec(t))) return ({en:'Max {n}',ja:'最大{n}点',zh:'最多{n}件',tw:'最多{n}件',vi:'Tối đa {n}',es:'Máx {n}',pt:'Máx {n}',th:'สูงสุด {n}',id:'Maks {n}'}[lang] || 'Max {n}').replace('{n}', m[1]);
    if ((m = /^(\d[\d,]*)개$/.exec(t))) return ({en:'{n} items',ja:'{n}点',zh:'{n}件',tw:'{n}件',vi:'{n} món',es:'{n} u.',pt:'{n} un.',th:'{n} ชิ้น',id:'{n} item'}[lang] || '{n}').replace('{n}', m[1]);
    if ((m = /^(\d[\d,]*)원$/.exec(t))) return ({en:'KRW {n}',ja:'{n}ウォン',zh:'{n}韩元',tw:'{n}韓元',vi:'{n} KRW',es:'{n} KRW',pt:'{n} KRW',th:'{n} วอน',id:'{n} KRW'}[lang] || '{n} KRW').replace('{n}', m[1]);
    if ((m = /^(\d[\d,]*(?:\.\d+)?)초$/.exec(t))) return m[1] + 's';
    return null;
  }

  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|CODE|PRE)$/;

  function fixText(node, assign) {
    var raw = node.nodeValue;
    if (!raw || !/[가-힣]/.test(raw)) return;
    var out = tr(raw);
    if (out == null || out === raw.trim()) return;
    var lead = raw.match(/^\s*/)[0], tail = raw.match(/\s*$/)[0];
    assign(lead + out + tail);
  }

  function walk(root, assign) {
    if (!root) return;
    if (root.nodeType === 3) {
      fixText(root, assign || function (v) { root.nodeValue = v; });
      return;
    }
    if (root.nodeType !== 1 || SKIP.test(root.nodeName)) return;
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: function (n) {
        if (n.nodeType === 1 && (SKIP.test(n.nodeName) || n.isContentEditable)) return NodeFilter.FILTER_REJECT;
        return n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    }, false);
    var n;
    while ((n = tw.nextNode())) fixText(n, function (v) { n.nodeValue = v; });
  }

  function fixAttrs(el) {
    ['aria-label', 'placeholder', 'title', 'alt'].forEach(function (a) {
      var v = el.getAttribute && el.getAttribute(a);
      if (v && /[가-힣]/.test(v)) { var o = tr(v); if (o) el.setAttribute(a, o); }
    });
  }

  function run() {
    walk(document.body);
    var els = document.body.querySelectorAll('[aria-label],[title],[placeholder],[alt]');
    for (var i = 0; i < els.length; i++) fixAttrs(els[i]);
    /* 그 뒤에 새로 그려지는 화면(목록·시트·결과)도 같은 규칙으로 */
    try {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var mu = muts[i];
          if (mu.type === 'characterData') { fixText(mu.target, function (v) { mu.target.nodeValue = v; }); continue; }
          for (var j = 0; j < mu.addedNodes.length; j++) walk(mu.addedNodes[j]);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  global.GOODS_I18N = { t: tr, lang: lang };
})(window);
