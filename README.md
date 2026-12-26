# Squad Strike

Game bắn súng 3D nhiều người chơi trên trình duyệt: 10 nhân vật chia 5 vai, 5 bản đồ, 3 chế độ, có bot.

## Chơi cùng nhau

**Qua Claude artifact (không cần server).** Mọi người mở cùng một link, một người tạo phòng rồi gửi mã 4 chữ. Trận đấu chạy trong tab của người tạo phòng, nên người đó phải giữ tab mở và để hiện trên màn hình.

**Qua mạng LAN.**

    npm install
    npm run play

Terminal in ra địa chỉ LAN để mọi người mở bằng Chrome hoặc Edge. Đổi cổng: `PORT=9000 npm run play`.

## Chế độ

- **Đấu đội:** ai thích nhân vật nào thì chọn, đội hạ đủ 40 địch trước thì thắng.
- **Chọn vai 5v5:** mỗi đội 5 người, mỗi người giữ một vai khác nhau. Ghế trống do bot ngồi. Thắng khi đủ 50.
- **Hỗn chiến:** một mình chống tất cả.

## Phím

| Phím | Việc |
| --- | --- |
| W A S D, chuột | Di chuyển, ngắm |
| Shift, Space | Chạy nhanh, nhảy |
| Ctrl hoặc Z | Ngồi, bấm lúc đang chạy nhanh thì trượt |
| Chuột trái, chuột phải | Bắn, ngắm qua kính |
| R, 1, 2, con lăn | Nạp đạn, đổi súng |
| Q, E, C | Ba kỹ năng |
| X | Chiêu cuối |
| G | Lựu đạn |
| M | Mở, đóng bản đồ: tên khu vực, đồng đội, điểm A và B |
| Tab, Esc | Bảng điểm, tạm dừng |

Ctrl đi kèm W là lệnh đóng tab của trình duyệt. Chơi toàn màn hình (nút trong màn hình tạm dừng) để game giữ được phím này, hoặc dùng Z để ngồi.

## Phát triển

    npm run dev              # server ở 8080, giao diện ở 5173, tự cập nhật khi sửa mã
    npm test                 # luật chơi, kỹ năng, sát thương theo bộ phận, đường đi trên bản đồ
    npm run build:artifact   # tạo dist-artifact/: index.html cùng agents/, guns/, maps/, tex/

Artifact cần khả năng `room` và `ui`. Tải lên cả thư mục `dist-artifact/` và giữ nguyên đường dẫn.

- `shared/config.js`: chỉ số súng, nhân vật, kỹ năng, luật thắng. `shared/hit.js`: vùng trúng đạn trên người.
- `shared/maps.js`: danh sách bản đồ. Mỗi file trong `shared/maps/` là mặt bằng của một bản đồ, chỉ có dữ liệu: `dunes.js` (Đồi Cát), `toscana.js` (Toscana), `medina.js` (Phố Xanh), `lagoon.js` (Thành Phố Nổi), `cloister.js` (Tu Viện Mây). `town.js` biến mặt bằng thành bản đồ, `carve.js` khoét đường và phòng ra khỏi khối nhà. `shared/map.js`: va chạm và tia ngắm, dùng chung cho server và client.
- `server/hub.js`: phòng và người chơi, dùng chung cho cả LAN lẫn artifact. `server/room.js`: luật trận. `server/skills.js`: kỹ năng. `server/bots.js`: bot.
- `src/`: phần chạy trong trình duyệt, chia theo chức năng:
  - `core/`: kiểu dữ liệu, lưu cài đặt, tải file. `net/`: WebSocket và đường truyền qua artifact (`live.ts`).
  - `match/`: điều khiển và vòng lặp trận. `ui/`: sảnh, HUD, icon, demo kỹ năng. `styles/`: CSS của từng phần.
  - `characters/`: tải nhân vật, xương, vật liệu, chuyển động; `looks.ts` là màu, cách phối mảng và độ thon của từng người, `physique.ts` nắn dáng khi tải. `weapons/`: mẫu súng, tay và súng góc nhìn thứ nhất, vỏ đạn; `finishes.ts` là màu sơn, `handling.ts` là cách từng khẩu loé lửa và thay đạn.
  - `world/`: bản đồ, ánh sáng, sân khấu ở sảnh. `effects/`: hạt, đạn, khói, lửa, đồ đặt ra sân. `render/`: các bước dựng hình, mức chất lượng, đoạn shader dùng chung (`surface.ts`).
- `dev/`: trang xem riêng từng khẩu súng và bản đồ khi chỉnh hình. `faces.html` dựng lại chân dung ở sảnh; đổi `looks.ts` thì mở trang này, lưu ảnh vào `public/agents`.
- `art/`: script Blender dựng hình. `paint.py` tự vẽ vật liệu bản đồ, `stylise.py` chuyển ảnh quét thành nét tranh tay, `town.py`, `cover.py`, `landmarks.py` dựng nhà cửa, chỗ nấp và công trình cao, `maps.py` nướng ánh sáng bản đồ, `agents.py` và các file `agent*.py` dựng nhân vật, `guns.py` dựng súng. Kết quả nằm trong `public/`.

Sửa khối va chạm trong `shared/maps.js` hay `shared/maps/` thì phải chạy lại `art/maps.py` cho bản đồ đó, nếu không hình và va chạm sẽ lệch nhau.

## Nguồn

Bản đồ: mặt bằng tự thiết kế. Vật liệu: tự vẽ bằng `art/paint.py`, phần còn lại từ Poly Haven (CC0), vẽ lại bằng `art/stylise.py`. Cơ thể gốc: Human Base Meshes của Blender Studio (CC0). Font: Big Shoulders Display, Be Vietnam Pro (OFL).
