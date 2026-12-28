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
| Tab, Esc | Bảng điểm, tạm dừng |

Trong phòng, game chặn các phím tắt của trình duyệt như Ctrl + R (tải lại), Ctrl + S. Riêng Ctrl + W (đóng tab), Ctrl + T, Ctrl + N thì trình duyệt chỉ nhường khi chơi toàn màn hình trên Chrome hoặc Edge: tick **Tự vào toàn màn hình khi chơi** ở màn hình tạm dừng, hoặc dùng Z để ngồi.

## Phát triển

    npm run dev              # giao diện ở 5173, server riêng ở 8090 (đổi bằng GAME_PORT), tự cập nhật khi sửa mã
    npm test                 # luật chơi, kỹ năng, sát thương theo bộ phận, lệnh debug
    npm run build:artifact   # tạo dist-artifact/: index.html cùng agents/, guns/, maps/, tex/

Artifact cần khả năng `room` và `ui`. Tải lên cả thư mục `dist-artifact/` và giữ nguyên đường dẫn.

### Công cụ dev

Chạy `npm run dev` rồi mở `http://localhost:5173/dev/` để xem nhân vật và chỉnh dáng, hoặc `http://localhost:5173/?try=loi` để vào phòng tập có bảng debug. Hướng dẫn đầy đủ: [dev/README.md](dev/README.md).

Chỉ `npm run dev` có các công cụ này. Khi đang chạy dev, ai cùng mạng LAN mở trang cũng dùng được lệnh debug.

### Mã nguồn

- `shared/config.js`: chỉ số súng, nhân vật, kỹ năng, luật thắng. `shared/hitbox.json`: vùng trúng đạn trên người, chỉnh ở `/dev/`; `shared/hit.js` tính viên đạn trúng chỗ nào.
- `shared/maps.js`: khối va chạm của 5 bản đồ. `shared/map.js`: va chạm và tia ngắm, dùng chung cho server và client.
- `server/hub.js`: phòng và người chơi, dùng chung cho cả LAN lẫn artifact. `server/room.js`: luật trận. `server/skills.js`: kỹ năng. `server/bots.js`: bot.
- `src/live.ts`: đường truyền qua artifact. `src/match.ts`: điều khiển và vòng lặp trận. `src/quality.ts`: các mức chất lượng.
- `art/`: script Blender dựng hình. `maps.py` nướng ánh sáng bản đồ, `agents.py` và các file `agent*.py` dựng nhân vật, `guns.py` dựng súng. Kết quả nằm trong `public/`.

Map dựng bằng khối (`blocks: true`, hiện có `toscana_blocks`): mỗi mặt là một hình chữ nhật phẳng, cửa sổ, cửa và viền đá là ảnh in lên. `art/atlas.py` in các mẫu chi tiết thành `public/tex/facade_*` và `steps_*`, `art/blocks.py` dựng khối. `slopes: true` cho người chơi đi cầu thang như đi dốc trơn, dù nhìn vẫn là bậc. Dựng lại:

```
node art/dump.mjs <thư mục tạm>
blender -b --factory-startup -P art/atlas.py
blender -b --factory-startup -P art/maps.py -- <thư mục tạm> toscana_blocks
```

Đồ vật rời (thùng, xe hoa quả, ban công, đài phun nước...) không dính vào map và dùng lại được ở mọi map:

- `shared/props.json`: tên, kích thước và vật nào chặn người, chặn đạn. `art/props.py` dựng hình (chạy bằng Python có numpy, không cần Blender), ghi ra `public/props.json`.
- Đặt vật vào map: thêm vào `objects` của map một dòng `{ "id": "cart", "p": [x, y, z], "turn": 90, "s": [1, 1, 1], "c": "#c8573a" }`. `p` là giữa chân vật, tính bằng mét từ giữa map; `turn` là độ xoay, `s` là tỉ lệ, `c` là màu sơn; ba số sau bỏ trống cũng được. Vật treo tường có lưng quay về tường.
- Danh sách của Toscana khối: `shared/maps/toscana_blocks.objects.json`. Thêm, bớt, dời vật không cần nướng lại ánh sáng. `art/objects.py` tạo danh sách này lần đầu từ map gốc; chạy lại sẽ ghi đè những chỗ đã sửa tay.
- Cửa sổ và cửa chính được chia thành các cột đều nhau trong `spots()` của `art/blocks.py`. Sửa cách chia thì nướng lại map, rồi chạy `python art/objects.py <thư mục tạm> toscana toscana_blocks walls` để ban công, mái hiên và đèn theo kịp; các vật khác giữ nguyên.

Sửa khối va chạm trong `shared/maps.js` thì phải chạy lại `art/maps.py` cho bản đồ đó, nếu không hình và va chạm sẽ lệch nhau.

## Nguồn

Vật liệu: Poly Haven (CC0). Cơ thể gốc: Human Base Meshes của Blender Studio (CC0). Font: Big Shoulders Display, Be Vietnam Pro (OFL).
