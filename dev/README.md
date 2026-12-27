# Công cụ dev

Bộ công cụ để xem nhân vật, chỉnh dáng, đổi skin và thử trận khi làm game. Chỉ chạy với `npm run dev`; bản `npm run play` và artifact không có.

## Mở

    npm install
    npm run dev

| Địa chỉ | Dùng để |
| --- | --- |
| `http://localhost:5173/dev/` | Xem nhân vật, chỉnh dáng |
| `http://localhost:5173/dev/skins.html` | Đổi màu, thay texture, chọn skin |
| `http://localhost:5173/?try=loi` | Vào thẳng phòng tập, có bảng debug |
| `http://localhost:5173/dev/guns.html` | Xem súng |
| `http://localhost:5173/dev/maps.html` | Xem bản đồ |

Nếu cổng 5173 đang bận, terminal sẽ in ra địa chỉ khác. Server game của bản dev chạy ở cổng 8090, đổi bằng biến môi trường `GAME_PORT`.

Sửa code giao diện thì trang tự cập nhật. Sửa `server/` hoặc các file `dev/*.mjs` thì phải tắt rồi chạy lại `npm run dev`.

## Bố cục trang Dáng

- **Trên cùng:** đổi trang, nhân vật, súng, vào phòng tập, trang súng và bản đồ.
- **Bên trái:** chọn tư thế, động tác, góc nhìn thứ nhất. Phía dưới là **Kiểm tra vặn**.
- **Giữa:** nhân vật, dưới là tốc độ phát và các nút thử động tác.
- **Bên phải:** thanh kéo theo từng bộ phận, dưới là **Lưu vào game**.

## Xem nhân vật

Kéo chuột trái để xoay, cuộn để phóng to, kéo chuột phải để dời.

- **Súng**, **Ngẩng, cúi**, **Bắn**, **Nạp đạn**, **Ngã**: xem dáng phản ứng thế nào.
- **Hiển thị** (góc trên bên phải khung nhìn): vùng trúng đạn, khung xương, khung lưới, model nhìn từ xa, và các hiệu ứng viền đồng đội, viền địch, tàng hình, cường hoá, giáp, bị làm chậm.

Địa chỉ trang nhớ nhân vật và dáng đang xem, ví dụ `/dev/?agent=cuvo&move=ads`.

## Chỉnh dáng

1. Chọn nhân vật.
2. Chọn một tư thế, một động tác hoặc một góc nhìn thứ nhất.
3. Chọn bộ phận ở bên phải rồi kéo thanh trượt. Nhân vật đổi theo ngay.
4. Bấm **Chỉ [nhân vật]** hoặc **Áp dụng cho tất cả** để lưu.
5. Đợi terminal báo đã build lại, rồi tải lại trang game.

### Tư thế và động tác

Mỗi cái có bộ số riêng, sửa cái này không đổi cái kia.

- **Tư thế:** Thả lỏng, Vác lên vai, Đeo sau lưng, Chống xuống đất, Đứng thủ, Ngắm, Ngồi, Ngồi ngắm.
- **Động tác:** Tiến, Lùi, Đi ngang, Chạy nhanh, Đi ngắm, Ngồi đi, Ngồi đi ngắm, Nhảy, Trượt.
  Bốn dáng đầu là lúc đứng ở menu, phòng chờ và bục thắng; nhân vật tự đổi qua lại sau mỗi 8 tới 15 giây. Muốn một nhân vật chỉ dùng vài dáng thì tick ở mục **Dáng … dùng ở menu, phòng chờ** ngay dưới danh sách; tick là lưu luôn. Chỉ tick một dáng thì nó đứng yên dáng đó. Trong trận, người đứng yên luôn dùng **Đứng thủ**. Súng ngắn hơn 0,8 m (SMG, PDW) không chống xuống đất trong game vì tay không với tới nòng.
- **Góc nhìn thứ nhất:** Cầm súng, Đưa lên ngắm, Cầm súng chạy nhanh, Cầm súng trượt. Đây là tay súng của chính người chơi, dùng chung cho mọi khẩu; súng lục tự lệch đi một chút. Chấm trắng là tâm màn hình.
- **Tung skill:** tay trái khi dùng Q, E, C, X và ném lựu đạn (G), nhìn từ góc thứ nhất. Mỗi nút một bộ số. Người chơi khác chưa thấy động tác này.

| Nhóm | Có ở | Chỉnh |
| --- | --- | --- |
| Chân | tư thế, động tác | Dang rộng, chân trước chân sau, hạ thấp người, đẩy hông |
| Thân | tư thế, động tác | Ngả trước, xoay vai |
| Súng | tư thế, động tác | Vị trí, chúc nòng, quay nòng, lật nghiêng |
| Khuỷu tay | tư thế, động tác | Hai khuỷu xoè ra |
| Đầu | tư thế, động tác | Nghiêng, cúi, quay, đưa sang bên, rụt cổ, vươn ra |
| Chỗ để súng | Vác lên vai, Đeo sau lưng, Chống xuống đất | Vị trí, dựng hoặc chúc nòng, nghiêng, xoay quanh nòng. Báng súng tự chạm đất ở dáng chống |
| Tay phải, Tay trái | ba dáng trên, với tay không cầm súng | Vị trí tính từ vai (hoặc từ đầu nòng khi chống súng), hướng bàn tay |
| Bước chân | động tác đi, chạy | Sải dài, nhấc cao, người nhún, lắc hông, xoay hông theo hướng đi (1 là mức gốc) |
| Bàn chân | Nhảy, Trượt | Đưa ra trước, nhấc lên, chân trái cao hơn, chúc mũi chân |
| Vị trí súng | góc nhìn thứ nhất | Vị trí, dựng nòng lên (kéo sang trái, tới gần thẳng đứng) hoặc chúc xuống, quay nòng, nghiêng, nhún khi đi. **Đưa lên ngắm** chỉ có đẩy ra xa và nhún, để kính luôn trúng tâm |
| Cánh tay | góc nhìn thứ nhất | Hai khuỷu xoè ra, vai hạ thấp |
| Tay tung | Tung skill | Vị trí tay lúc vươn xa nhất, rời khỏi súng bao nhiêu, cả động tác dài mấy giây |
| Bàn tay | Tung skill | Ngửa, quay, lật bàn tay, khuỷu xoè ra |
| Súng khi tung | Tung skill | Hạ xuống, dựng hoặc chúc nòng, quay, nghiêng |

Ở góc nhìn thứ nhất, kéo chuột để xoay quanh tay súng, cuộn hoặc kéo **Phóng to** để nhìn gần hay xa, kéo chuột phải để dời, **Về góc trong game** để trở lại. Khung sáng là phần người chơi thấy, ẩn đi khi đang xoay. Xoay và phóng to không đổi gì trong game.

Ở **Tung skill**, thanh thời gian dừng sẵn ở chỗ tay vươn xa nhất để dễ chỉnh. Bấm **Phát** để xem cả động tác. Mỗi nhân vật có skill khác nhau, nên thường lưu bằng **Chỉ [nhân vật]**; **Áp dụng cho tất cả** đổi cùng phím đó của mọi nhân vật.

Dưới khung nhìn là thanh thời gian: **Phát** / **Dừng** (hoặc phím cách), kéo thanh để tua tới đúng lúc cần xem. Khi dừng, thanh trượt vẫn đổi dáng ngay. Bắn, nạp đạn, tung skill, ngã cũng tua được; tích **Lặp lại** để chạy liên tục.

Khi hai động tác xảy ra cùng lúc, game pha các bộ số:

- Đi chéo là pha giữa Tiến (hoặc Lùi) và Đi ngang. Đi ngang trái và phải dùng chung một bộ số.
- Vừa ngắm vừa nhảy hoặc trượt: súng, tay, đầu theo **Ngắm**; thân và chân theo **Nhảy** hoặc **Trượt**.

### Lưu cho ai

| Nút | Việc |
| --- | --- |
| **Chỉ [nhân vật]** | Lưu số riêng cho nhân vật đang chọn |
| **Áp dụng cho tất cả** | Lưu thành số chung. Nhân vật khác đã có số riêng thì vẫn giữ số riêng |
| **Dùng lại số chung** | Bỏ số riêng của nhân vật ở tư thế hoặc động tác đang chọn |

Hai nút lưu đầu áp dụng cho mọi tư thế và động tác có dấu • của nhân vật đang chọn, không chỉ cái đang xem.

### Quay lại số cũ

| Nút | Việc |
| --- | --- |
| **↺** cạnh mỗi số | Về số đã lưu, bấm lần nữa thì về số gốc |
| **Bỏ mọi thay đổi của …** | Cả tư thế hoặc động tác về lần lưu gần nhất |
| **Đưa cả … về số gốc** | Cả tư thế hoặc động tác về số ban đầu của game |

Các nút này chưa ghi gì vào game cho tới khi bạn lưu. Số chưa lưu còn nguyên khi tải lại trang, nhưng mất khi đóng tab.

Các nút cho cả tư thế, cùng **Chép số từ chỗ khác**, nằm trong mục **Chép số, quay lại số cũ** ở cuối cột phải.

**Chép số từ chỗ khác** lấy số của tư thế, động tác khác, hoặc của nhân vật khác có số riêng.

### Cần biết

- Tư thế và động tác là dáng người khác nhìn thấy, không ảnh hưởng tay súng của chính bạn; phần đó chỉnh ở **Góc nhìn thứ nhất**.
- Đổi dáng không đổi vùng trúng đạn. Bật **Vùng trúng đạn** để xem người có lệch ra ngoài không; vùng này nằm ở `shared/hit.js`.
- Chỉ lưu được từ trình duyệt trên chính máy đang chạy dev.

## Đổi skin

Mở `http://localhost:5173/dev/skins.html`, hoặc bấm **Skin** ở góc trên bên trái.

1. Chọn nhân vật, rồi chọn skin muốn sửa ở bên trái. **Gốc** là ảnh ban đầu, không bao giờ bị ghi đè.
2. Sửa theo một hoặc cả hai cách:
   - **Lấy màu trên người**, bấm vào chỗ muốn đổi, rồi chọn màu mới. Thanh kéo bên cạnh là độ lan: kéo xuống nếu lan sang chỗ khác, kéo lên nếu còn sót.
   - **Thay ảnh…**, hoặc kéo thả ảnh vào trang. Ảnh vuông, PNG, JPG hoặc WebP; ảnh được đưa về 1024×1024.
3. Đặt tên rồi bấm **Lưu thành skin mới**.
4. Bấm **Dùng trong game**. Đợi terminal báo đã build lại rồi tải lại trang game.

Muốn vẽ bằng phần mềm khác: bấm **Tải ảnh về** để lấy ảnh đang xem, **Tải khung UV** để biết mảng nào nằm ở đâu, vẽ xong thì **Thay ảnh…**.

Skin chỉ đổi ảnh màu. Model, độ sần bề mặt và ảnh đại diện trong menu giữ nguyên. Mỗi nhân vật dùng một skin cho mọi người chơi; người chơi chưa tự chọn skin trong game được.

Ảnh nằm ở `public/agents/skins/`, tên và skin đang dùng nằm ở `src/skins.json`. Khi commit phải kèm cả hai.

## Kiểm tra vặn

Dòng trạng thái báo ngay nếu dáng đang xem có khớp bị xoắn quá mức. **Quét con này** hoặc **Quét tất cả** chạy thử mọi tư thế, động tác và góc nhìn thứ nhất, kể cả lúc chuyển động tác, nạp đạn, ngẩng và cúi, rồi liệt kê:

- khớp xoắn quá giới hạn,
- xương xoay giật trong 1 khung hình,
- hai bàn chân xuyên nhau.

Bấm vào một dòng để mở đúng chỗ đó. Quét cũng tính cả số chưa lưu, nên hãy quét lại sau khi kéo mạnh tay. Giới hạn của từng khớp nằm ở đầu `dev/twist.ts`. Công cụ không phát hiện được súng hay áo xuyên vào người.

## Phòng tập

`/?try=loi` vào thẳng trận Đấu đội, bot đứng yên và trận không kết thúc.

| Tham số | Giá trị |
| --- | --- |
| `try` | `loi`, `bong`, `cuvo`, `ung`, `voithep`, `role`, `hoaho`, `suong`, `sen`, `cong` |
| `map` | `depot` (mặc định), `market`, `mill`, `citadel`, `lab` |
| `bots` | 0 đến 11, mặc định 3 |

Ví dụ: `/?try=sen&map=mill&bots=5`.

### Bảng debug

Bảng hiện trong mọi trận của bản dev. Bấm Esc để có chuột mà dùng bảng.

| Phím | Việc |
| --- | --- |
| F2 | Thu gọn, mở bảng |
| F3 | Kéo địch là bot tới trước mặt |
| F4 | Hồi đầy máu |

- **Bật, tắt:** bất tử, đạn vô hạn, kỹ năng không hồi, bot đứng yên, trận không kết thúc, hiện vùng trúng đạn, hiện khối va chạm. Trình duyệt nhớ lựa chọn cho lần sau.
- **Bấm một lần:** đầy chiêu cuối, hạ hết địch là bot, thêm hoặc bớt bot, đổi nhân vật ngay.
- **Số liệu:** fps, ping, mức đồ hoạ, lệnh vẽ, tam giác, vị trí, hướng nhìn.

Ai cùng mạng LAN mở trang dev cũng dùng được các lệnh này, nên đừng dùng bản dev để chơi thật.

## Xem súng và bản đồ

- Súng: `/dev/guns.html?guns=ar,smg&mode=views`. `mode` là `views` (nhiều góc), `fp` (góc nhìn thứ nhất) hoặc `rig` (các bước chuyển động). Thêm `ads=1` để ngắm, `agent=sen` để đổi tay.
- Bản đồ: `/dev/maps.html?id=depot&q=mid`. `q` là `low`, `mid` hoặc `high`. Đổi góc nhìn bằng `view([x,y,z],[x,y,z],fov)` trong console.

## Các file

| File | Việc |
| --- | --- |
| `src/pose.json` | Số đang dùng trong game: `all` là số chung, `own` là số riêng từng nhân vật |
| `src/soldier.ts` | Đọc số và dựng dáng |
| `src/viewmodel.ts` | Tay súng góc nhìn thứ nhất |
| `dev/pose-first.json` | Số gốc, dùng cho nút về số gốc |
| `dev/tune.ts` | Thanh trượt, khoảng kéo và tên của từng số |
| `dev/index.ts`, `dev/index.html` | Trang xem nhân vật |
| `dev/skins.ts`, `dev/skins.html` | Trang đổi skin |
| `dev/recolor.ts` | Đổi màu mà giữ nếp gấp, bóng đổ |
| `dev/viewer.ts`, `dev/dev.css` | Khung nhìn 3D và giao diện dùng chung |
| `dev/look.ts` | Xoay, phóng to, dời góc nhìn thứ nhất |
| `dev/player.ts` | Phát, dừng, tua động tác |
| `dev/twist.ts` | Đo khớp bị vặn, giật |
| `src/stands.json` | Dáng được tick cho từng nhân vật ở menu; ai không có tên thì dùng mọi dáng |
| `dev/savestand.mjs` | Ghi `src/stands.json` |
| `dev/savepose.mjs` | Kiểm tra số, ghi `src/pose.json` |
| `dev/saveskin.mjs` | Kiểm tra và ghi skin |
| `dev/local.mjs` | Chỉ cho máy đang chạy dev được ghi, rồi build lại bản chơi |
| `dev/debug.ts` | Bảng debug trong trận |
| `dev/shapes.ts` | Vẽ vùng trúng đạn và khối va chạm |
| `dev/start.mjs` | Lệnh `npm run dev` |
| `server/debug.js` | Lệnh debug phía server |

Muốn đưa dáng mới cho người khác thì commit `src/pose.json` và `src/stands.json`.

### Thêm một chỉ số

1. Thêm số vào mọi bộ cần có nó trong `src/pose.json` (cả `all` lẫn `own`) và `dev/pose-first.json`.
2. Dùng số đó trong `update()` của `src/soldier.ts`, hoặc `src/viewmodel.ts` nếu là góc nhìn thứ nhất.
3. Thêm một dòng vào `GROUPS` trong `dev/tune.ts`.
4. Chạy `npm test`; `test/pose.test.js` báo nếu có bộ bị thiếu số.

## Khi gặp lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| Lưu rồi mà game không đổi | Đợi terminal báo đã build lại rồi tải lại trang. Nếu báo lỗi build thì sửa lỗi trước |
| Báo "Chỉ lưu được từ máy đang chạy dev" | Mở trang bằng `localhost` trên máy đang chạy dev, không dùng địa chỉ LAN |
| Báo "Số không hợp lệ" | Trang đang mở là bản cũ. Tải lại trang |
| Không thấy bảng debug | Kiểm tra đang ở cổng của `npm run dev` (5173), không phải 8080 |
