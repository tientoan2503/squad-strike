---
name: lam-map
description: Làm map mới hoặc sửa map cho Squad Strike (mặt bằng, va chạm, vật rời, nướng ánh sáng, chống camp nhà, đo FPS, thử với bot). Dùng khi người dùng nói làm map, thêm map, sửa đường, thêm chỗ nấp, dốc, sông, cầu, bụi cỏ, map bị lag, vật bị kẹt vào tường.
---

# Làm map cho Squad Strike

Người dùng nói tiếng Việt và mới dùng GitHub: trả lời ngắn, dễ hiểu. Không commit, push hay deploy khi chưa được bảo. Không sửa model nhân vật.

## Luật đã chốt

**Dựng hình**
- Dựng bằng khối cơ bản: mỗi mặt là một mảng phẳng, chi tiết (gạch, cửa, viền đá) là ảnh in lên. Không vẽ chi tiết bằng tam giác. Cả map kể cả vật rời nên dưới 50.000 tam giác và dưới 40 lượt vẽ.
- Thùng, xe, đài phun nước, đá, cây, trụ là **vật rời** trong `shared/props.json`, đặt vào `objects` của map, không dính vào map. Bình hoa và đồ lặt vặt không thuộc về map.
- Cầu thang nhìn là bậc nhưng đi như dốc trơn (`slopes: true`).
- Cửa sổ, cửa chính chia đều, không đè nhau.
- Thấy đặc thì phải chặn người và đạn; thấy trống (gầm xe, giữa đầu và chân cột, gầm cầu) thì đạn phải bay qua.
- Tiếng chân khớp mặt sàn, kể cả nước, cỏ, gỗ.

**Lối chơi**
- Đường chính rộng từ 9 m trở lên cho 5v5, lối trong rừng hay ngõ từ 4 m. Vật nấp giữa đường phải chừa ít nhất 1,5 m mỗi bên.
- Mỗi nhà có ít nhất 2 cửa ra, tốt nhất là 3, cửa nào cũng có khúc quanh. Từ ngoài không thấy điểm hồi sinh nào, và gần như không chỗ nào canh được mọi cửa. Muốn nhà thoáng thì bỏ tường, chỉ để 4–5 vật che (`column`, `column_stub`, `column_fallen`); vật nằm cao 1,5 m sát điểm hồi sinh che được như tường. Dò vị trí bằng máy để điểm hồi sinh khuất hẳn mà lối đi vẫn rộng: từ 3,5 m sát tường, 3 m giữa các vật (xem phần Ruins trong `rift.js`).
- Không đường ngắm nào chạy từ nhà này sang nhà kia, kể cả từ mép nhà: hai tay bắn tỉa đứng ở nhà bắn nhau là hỏng trận. Đường thẳng thì đặt tường so le hai bên cộng một khối cao ở giữa (xem `Lane Wall` trong `rift.js`), vẫn chừa lối rộng từ 6 m.
- Ngay điểm hồi sinh và trước mỗi cửa đều có chỗ nấp. Map có `fountains` thì sảnh hồi sinh đốt địch (`server/fountain.js`).
- Không ai được đứng trên đỉnh vách hay đỉnh vật cao để bắn xuống. Trong `rift.js`, đá và mọi vật cao hơn 1,6 m có cờ `sky`: với người thì cao vô tận, còn đạn, lựu đạn và drone vẫn bay qua phía trên.
- Cây thông đặt dưới đất theo cụm 2–3 cây khác cỡ, sát vách, chừa lối từ 3,3 m.
- Bụi cỏ cao ngang ngực (khoảng 1,2 m), đi xuyên qua được, che thân người khi ngồi.
- Hai đội đi tới từng điểm xa gần như nhau. Map đối xứng thì chỉ viết nửa của đội xanh, nửa kia lấy bằng `turned`.
- Người dùng gửi hình mẫu thì mặt bằng phải theo hình đó. Vẽ mặt bằng ra ảnh, so với hình **trước khi** dựng tiếp.

## Các bước

1. **Chọn cách dựng.** Phố xá, nhà cửa, góc vuông: `town()` trong `shared/maps/town.js`, mẫu là `medina.js` và `toscana.js`. Ngoài trời, vách và dốc chạy chéo: `terrain()` trong `shared/maps/terrain.js`, mẫu là `rift.js`.
2. **Viết mặt bằng** ở `shared/maps/<id>.js`, thêm vào `shared/maps.js`. Đất chồng lên đất (cầu, nóc hang) để trong `roofs`; gầm phải cao từ 1,9 m vì người cao 1,75 m.
3. **Đo ngay**, trước khi làm đẹp:
   ```
   node .claude/skills/lam-map/scripts/kiem-tra.mjs <id>
   ```
   Sửa đến khi không còn vật kẹt và không điểm hồi sinh nào bị nhìn thấy.
   Cầu vòm chui qua được: `arch()` trong `terrain.js`. Chân vòm (`spring`) phải cao từ 1,85 m.
   Mỗi loại khu vực một màu nền riêng (đường, rừng, sông, nhà) để liếc là biết đang ở đâu, và đặt `t` cho khu vực để bản đồ nhỏ tô cùng màu; cả map một tông thì không ai nhận ra bố cục. Tên khu vực viết tiếng Việt.
   Màu: chất liệu `mudwall` (tường đất) và `soil` (nền đất) gần như không màu, nhuộm bằng `c`. Tông của map chủ yếu do `light` quyết định; đừng vừa nhuộm mặt đậm vừa để đèn đậm cùng một màu, sẽ bị gắt. Đường đi phải sáng hơn tường để nhìn rõ người. Vẽ chất liệu mới trong `art/paint.py`.
4. **Nướng nháp** (khoảng 10 giây), rồi xem ở `/dev/maps.html?id=<id>&q=mid`. Trong console, `view([x,y,z],[x,y,z],fov)` chụp từ một chỗ; xem từ trên cao, từng đường, trong nhà, gầm cầu, hang.
   ```
   node art/dump.mjs <thư mục tạm>
   blender -b --factory-startup -P art/maps.py -- <thư mục tạm> <id> quick
   ```
   Đổi hình vật rời thì sửa `art/props.py` và chạy `python art/props.py`. Dời vật rời không cần nướng lại.
5. **Cho bot đánh thử**, chạy cùng lúc với một map cũ để so:
   ```
   node .claude/skills/lam-map/scripts/tran-bot.mjs <id>
   ```
   Không bot nào được kẹt, số lần chết hai bên gần nhau, ít ai chết trong 4 giây sau khi hồi sinh, và đường nào cũng có người. Map có nhiều đường thì khai báo `lanes` để bot chia nhau đi.
6. **Vào trận thật**: `/?try=loi&map=<id>&bots=9`. Khởi động lại `npm run dev` trước, vì server chỉ đọc danh sách map lúc bật. Mở bản đồ (M) xem tên khu vực.
7. **So chi phí vẽ** với `toscana_blocks` ở cùng mức hình ảnh. Trang chạy ẩn báo FPS sai; đo thời gian vẽ bằng `view()` kèm `readPixels` rồi mới kết luận.
8. **Nướng thật**: lệnh ở bước 4 bỏ chữ `quick`, mất khoảng 1 phút. Chụp ảnh thẻ 1280 x 640 từ góc `shot`, lưu `public/maps/<id>_card.webp`.
9. **Test và tài liệu**: `npm test`, `npx tsc --noEmit -p .`, `npm run build`. Map có luật riêng thì viết test riêng như `test/rift.test.js`. Ghi map mới vào `README.md` và `dev/README.md`.

## Vật cử động

Vật rời cử động được nếu mỗi đỉnh theo công thức cos/sin trong `shared/shapes.js`. Hình vẽ (`mapshader.ts`) và chỗ chặn đạn dùng chung công thức và chung đồng hồ server (`setBeat`), nên đạn luôn khớp dáng đang thấy. Không để lại lỗ đạn trên phần cử động vì nó sẽ lơ lửng. Hiện chưa map nào dùng.

## Lỗi đã gặp

- Sửa mặt bằng, khối hay màu mà quên nướng lại thì hình lệch với va chạm.
- Một khu rộng chạy ngầm dưới tường nhà làm mất tường: chỗ nào có `areas` phủ tới là chỗ đó không còn đá. `kiem-tra.mjs` báo điểm hồi sinh bị nhìn thấy là dấu hiệu của lỗi này.
- Hai dải chéo chỉ chạm nhau ở góc để lại mẩu đá nhỏ giữa sông; cho chúng chồng nhau 1 đến 2 m.
- Hốc cạnh đường phải chồng vào đường, nếu không bot không vào được.
- Vật rời chỉ va chạm đúng khi xoay 0, 90, 180 hoặc 270 độ. Tường thấp chạy chéo thì dùng khối có `cuts`, như lan can trong `arch()` của `terrain.js`. Tường cong thì khai `ring` trong `props.json` như `den_ring`: mỗi mảnh là [từ độ, đến độ, bán kính trong, ngoài, đáy, đỉnh], chừa mảnh là có khe. Chỗ đứng ở sảnh chờ (`stage`) phải trống, `test/rift.test.js` có kiểm.
- Cây trên vách cao hơn lưới ánh sáng nên từng bị đen; `skylit()` trong `src/world/world.ts` lo việc này cho map có `water`.
- Khối có `cuts` hoặc `ramp` kiểu `'d'` không phải hình hộp thẳng: mã mới duyệt `BOXES` phải dùng `clear`, `topAt`, `raySolid` của `shared/map.js`, đừng tự so `min` và `max`. Khối có `vault` thì mặt dưới cũng dốc, dùng `bottomAt`.
- Hai dốc nối nhau (cầu vòm) từng làm người đi bị khựng ở chỗ nối; `rift.test.js` có bài đi qua cầu hai chiều, giữ nó khi sửa `moveBody`.
- Gầm cầu, hang mà không có đèn thì đen kịt, người nấp trong đó không ai thấy: thêm vào `lamps` và `decor` loại `tube`.

## Giữ đường lui

Làm trên nhánh riêng, không đè map cũ: map làm lại thì thêm bản mới bên cạnh, như `toscana_blocks`. Người dùng quen thử tính năng ở Toscana khối (`toscana_blocks`); chỉ thử ở map khác khi đang làm chính map đó.
