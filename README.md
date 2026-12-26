# Squad Strike

Game bắn súng 3D nhiều người chơi trên trình duyệt: 10 nhân vật chia 5 vai, 5 bản đồ, 3 chế độ, có bot.

## Chơi cùng nhau

**Qua Claude artifact (không cần server).** Mọi người mở cùng một link, một người tạo phòng rồi gửi mã 4 chữ. Trận đấu chạy trong tab của người tạo phòng, nên người đó phải giữ tab mở và để hiện trên màn hình.

**Qua mạng LAN.**

    npm install
    npm run play

Terminal in ra địa chỉ LAN để mọi người mở bằng Chrome hoặc Edge. Đổi cổng: `PORT=9000 npm run play`.

**Qua Internet (Cloudflare, miễn phí).** Trang game và server trận đấu cùng chạy trên Cloudflare Workers: file tĩnh lấy từ `dist/`, còn `worker/index.js` chạy `server/hub.js` trong một Durable Object. Cấu hình nằm ở `wrangler.jsonc`.

    npx wrangler login    # lần đầu
    npm run deploy        # build rồi tải lên, in ra địa chỉ https://squad-strike.<tên-tài-khoản>.workers.dev
    npm run cf:dev        # chạy thử trên máy ở http://localhost:8787

Gói miễn phí cho Durable Object 100.000 request mỗi ngày. Cứ 20 tin người chơi gửi lên tính là 1 request, nên đủ khoảng 2 giờ trận 10 người mỗi ngày, lâu hơn nếu có bot thay người. Hết quota thì phải đợi tới 7 giờ sáng (00:00 UTC). Tải trang không tính vào quota.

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
| Tab, Esc | Bảng điểm, tạm dừng |

Ctrl đi kèm W là lệnh đóng tab của trình duyệt. Chơi toàn màn hình (nút trong màn hình tạm dừng) để game giữ được phím này, hoặc dùng Z để ngồi.

## Phát triển

    npm run dev              # server ở 8080, giao diện ở 5173, tự cập nhật khi sửa mã
    npm test                 # luật chơi, kỹ năng, sát thương theo bộ phận
    npm run build:artifact   # tạo dist-artifact/: index.html cùng agents/, guns/, maps/, sfx/, tex/

Artifact cần khả năng `room` và `ui`. Tải lên cả thư mục `dist-artifact/` và giữ nguyên đường dẫn.

- `shared/config.js`: chỉ số súng, nhân vật, kỹ năng, luật thắng. `shared/hit.js`: vùng trúng đạn trên người.
- `shared/maps.js`: khối va chạm của 5 bản đồ. `shared/map.js`: va chạm và tia ngắm, dùng chung cho server và client.
- `server/hub.js`: phòng và người chơi, dùng chung cho LAN, artifact và Cloudflare. `server/room.js`: luật trận. `server/skills.js`: kỹ năng. `server/bots.js`: bot.
- `worker/index.js`: server khi chạy trên Cloudflare, bọc `Hub` trong một Durable Object.
- `src/audio/`: âm thanh 3D. `engine.ts` lo hướng, khoảng cách, tường chặn và tiếng vang của từng bản đồ; `surface.ts` tìm mặt sàn dưới chân cho tiếng bước. Nghe thử ở `/dev/sound.html` khi chạy `npm run dev`.
- `src/live.ts`: đường truyền qua artifact. `src/match.ts`: điều khiển và vòng lặp trận. `src/quality.ts`: các mức chất lượng.
- `art/`: script Blender dựng hình. `maps.py` nướng ánh sáng bản đồ, `agents.py` và các file `agent*.py` dựng nhân vật, `guns.py` dựng súng, `sounds.sh` tải và cắt tiếng (cần ffmpeg có libopus và bsdtar). Kết quả nằm trong `public/`.

Sửa khối va chạm trong `shared/maps.js` thì phải chạy lại `art/maps.py` cho bản đồ đó, nếu không hình và va chạm sẽ lệch nhau.

## Nguồn

Vật liệu: Poly Haven (CC0). Cơ thể gốc: Human Base Meshes của Blender Studio (CC0). Font: Big Shoulders Display, Be Vietnam Pro (OFL).

Âm thanh, tất cả là bản thu thật:

- Tiếng súng: The Free Firearm Sound Library của Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney (CC0, opengameart.org).
- Bước chân: giày boot thu trên từng loại nền, từ freesound.org, đều CC0. sturmankin: bê tông, gạch men, sàn gỗ, thảm. Nox_Sound: đá, sỏi, cỏ, kể cả tiếng nhảy và tiếp đất. BlondPanda: sàn thép rỗng của một thang máy cũ, dùng cho container và xe. SoftDistortionFX: lưới sắt. florianreichelt: gỗ rỗng, dùng cho thùng gỗ. NachtmahrTV: lội vũng nước.
