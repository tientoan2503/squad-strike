# Squad Strike, ghi chú cho Claude

Game bắn súng 3D trên trình duyệt, làm cho vui, phi thương mại. Trả lời bằng tiếng Việt, ngắn, dễ hiểu; người làm mới dùng GitHub.

## Chạy

- `npm install`, rồi `npm run dev` (cần Node 22 trở lên). Game ở cổng 5173, công cụ ở `/dev/`. Đổi file trong `server/`, `shared/` hoặc `dev/*.mjs` thì phải chạy lại.
- Kiểm tra: `npm test`, `npx tsc --noEmit -p .`, `npm run build`.
- Tài liệu: `README.md` cho game, `dev/README.md` cho công cụ, nhân vật thử, trường bắn. Làm map thì dùng skill `lam-map`.

## Cách làm việc

- Không commit, push hay deploy khi chưa được bảo.
- Chỉ làm đúng bước được yêu cầu. Câu nào hiểu được hai cách thì chọn cách nhỏ. Không tự thêm súng, nhân vật hay bảng chọn mới.
- Làm xong đưa link để thử. Việc cần gu thẩm mỹ thì gửi ảnh cho chọn. Động tác trong trận phải nhanh, không bắt chờ lâu.
- Thử trong trận thì dùng map `toscana_blocks`; di chuyển, robot, mèo và bắn bia thì dùng map test `yard`: `/?try=<mã>&map=yard`. Map test phải có đủ mọi nhân vật và cùng một bộ tuỳ chọn (`dev/panel.ts`). Cơ chế mới thử trên từng vật thể, đừng quét cả map vì map sẽ làm lại.
- Đồ đang thử chỉ nằm trong trang dev, chưa cho vào game.
- Muốn nhân vật đẹp hơn thì sửa chuyển động trước, nhất là chân; không dựng lại model khi chưa được bảo.
- Sửa động tác thì hỏi lại có cập nhật hitbox theo không. Hitbox phải bám từng phần: đầu, cổ, ngực, bụng, bắp tay, cẳng tay, đùi, cẳng chân, bàn chân.
- Súng mới: tinh thần ARC Raiders, hình dáng riêng. Không chép súng quân sự, không gắn đồ trang trí hình thú.
- `src/pose.json` và `dev/robot.json` là số chỉnh tay, đừng hoàn lại.
- Giữ nguyên phần ghi nguồn trong README (Jungle Jim, Muru, Su Jian, CC-BY-4.0).

## Đang ở đâu (1/1/2027)

- **Meowchanic** (đang thử, `/?try=robot&map=yard`): mèo lái robot Tuna Can. Bắt đầu trong robot; robot hỏng thì mèo văng ra, cầm cờ lê 120 sát thương; đập chết một địch thì bấm R gọi robot mới rơi xuống trong 0,9 giây (`CALL` trong `dev/robotkit.js`).
- **Số 7, Số 10** (đang thử): có ở `/dev/` và map test, đánh như Volt; Số 10 thấp hơn.
- **Trường bắn:** `/?try=loi&map=yard&range`.
- **Chưa làm:** đưa robot vào trận thật (cần chiêu cuối có nạp, hitbox từng phần cho robot, phần server).
- Model gốc dùng để dựng lại mèo, Số 7 và Số 10 không nằm trong repo; chơi và sửa code không cần tới.
