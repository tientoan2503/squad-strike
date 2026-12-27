# Công cụ dev

Bộ công cụ để xem nhân vật, chỉnh dáng và thử trận khi làm game. Chỉ chạy với `npm run dev`; bản `npm run play` và artifact không có.

## Mở

    npm install
    npm run dev

| Địa chỉ | Dùng để |
| --- | --- |
| `http://localhost:5173/dev/` | Xem nhân vật, chỉnh dáng |
| `http://localhost:5173/?try=loi` | Vào thẳng phòng tập, có bảng debug |
| `http://localhost:5173/dev/guns.html` | Xem súng |
| `http://localhost:5173/dev/maps.html` | Xem bản đồ |

Nếu cổng 5173 đang bận, terminal sẽ in ra địa chỉ khác. Server game của bản dev chạy ở cổng 8090, đổi bằng biến môi trường `GAME_PORT`.

Sửa code giao diện thì trang tự cập nhật. Sửa `server/`, `dev/start.mjs` hoặc `dev/savepose.mjs` thì phải tắt rồi chạy lại `npm run dev`.

## Xem nhân vật

Kéo chuột trái để xoay, cuộn để phóng to, kéo chuột phải để dời.

- **Súng**, **Ngẩng, cúi**, **Bắn**, **Nạp đạn**, **Ngã**: xem dáng phản ứng thế nào.
- **Hiển thị**: vùng trúng đạn, khung xương, khung lưới, model nhìn từ xa.
- **Hiệu ứng**: viền đồng đội, viền địch, tàng hình, cường hoá, giáp, bị làm chậm.

Địa chỉ trang nhớ nhân vật và dáng đang xem, ví dụ `/dev/?agent=cuvo&move=ads`.

## Chỉnh dáng

1. Chọn nhân vật.
2. Chọn một tư thế hoặc một động tác.
3. Mở nhóm bộ phận rồi kéo thanh trượt. Nhân vật đổi theo ngay.
4. Bấm **Chỉ [nhân vật]** hoặc **Áp dụng cho tất cả** để lưu.
5. Đợi terminal báo đã build lại, rồi tải lại trang game.

### Tư thế và động tác

Mỗi cái có bộ số riêng, sửa cái này không đổi cái kia.

- **Tư thế:** Thả lỏng, Đứng thủ, Ngắm, Ngồi, Ngồi ngắm.
- **Động tác:** Tiến, Lùi, Đi ngang, Chạy nhanh, Đi ngắm, Ngồi đi, Ngồi đi ngắm, Nhảy, Trượt.

| Nhóm | Có ở | Chỉnh |
| --- | --- | --- |
| Chân | tất cả | Dang rộng, chân trước chân sau, hạ thấp người, đẩy hông |
| Thân | tất cả | Ngả trước, xoay vai |
| Súng | tất cả | Vị trí, chúc nòng, quay nòng, lật nghiêng |
| Tay | tất cả | Hai khuỷu xoè ra |
| Đầu | tất cả | Nghiêng, cúi, quay, đưa sang bên, rụt cổ, vươn ra |
| Bước chân | động tác đi, chạy | Sải dài, nhấc cao, người nhún, lắc hông (1 là mức gốc) |
| Bàn chân | Nhảy, Trượt | Đưa ra trước, nhấc lên, chân trái cao hơn, chúc mũi chân |

Kéo **Tốc độ phát** về 0 để nhân vật đứng hình giữa động tác rồi chỉnh.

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

**Chép số từ chỗ khác** lấy số của tư thế, động tác khác, hoặc của nhân vật khác có số riêng.

### Cần biết

- Đây là dáng người khác nhìn thấy. Tay súng góc nhìn thứ nhất nằm ở `src/viewmodel.ts`, không đổi theo.
- Đổi dáng không đổi vùng trúng đạn. Bật **Vùng trúng đạn** để xem người có lệch ra ngoài không; vùng này nằm ở `shared/hit.js`.
- Chỉ lưu được từ trình duyệt trên chính máy đang chạy dev.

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
| `dev/pose-first.json` | Số gốc, dùng cho nút về số gốc |
| `dev/tune.ts` | Thanh trượt, khoảng kéo và tên của từng số |
| `dev/index.ts`, `dev/index.html` | Trang xem nhân vật |
| `dev/savepose.mjs` | Kiểm tra số, ghi `src/pose.json`, build lại bản chơi |
| `dev/debug.ts` | Bảng debug trong trận |
| `dev/shapes.ts` | Vẽ vùng trúng đạn và khối va chạm |
| `dev/start.mjs` | Lệnh `npm run dev` |
| `server/debug.js` | Lệnh debug phía server |

Muốn đưa dáng mới cho người khác thì commit `src/pose.json`.

### Thêm một chỉ số

1. Thêm số vào mọi bộ cần có nó trong `src/pose.json` (cả `all` lẫn `own`) và `dev/pose-first.json`.
2. Dùng số đó trong `update()` của `src/soldier.ts`.
3. Thêm một dòng vào `GROUPS` trong `dev/tune.ts`.
4. Chạy `npm test`; `test/pose.test.js` báo nếu có bộ bị thiếu số.

## Khi gặp lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| Lưu rồi mà game không đổi | Đợi terminal báo đã build lại rồi tải lại trang. Nếu báo lỗi build thì sửa lỗi trước |
| Báo "Chỉ lưu được từ máy đang chạy dev" | Mở trang bằng `localhost` trên máy đang chạy dev, không dùng địa chỉ LAN |
| Báo "Số không hợp lệ" | Trang đang mở là bản cũ. Tải lại trang |
| Không thấy bảng debug | Kiểm tra đang ở cổng của `npm run dev` (5173), không phải 8080 |
