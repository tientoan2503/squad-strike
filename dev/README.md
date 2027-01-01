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
| `http://localhost:5173/dev/monitor.html` | Monitor súng, cho bot đánh thử |

Nếu cổng 5173 đang bận, terminal sẽ in ra địa chỉ khác. Server game của bản dev chạy ở cổng 8090, đổi bằng biến môi trường `GAME_PORT`.

Sửa code giao diện thì trang tự cập nhật. Sửa `server/` hoặc các file `dev/*.mjs` thì phải tắt rồi chạy lại `npm run dev`.

## Monitor súng

`/dev/monitor.html` cộng dồn số liệu súng của mọi trận trên bản dev; hết trận cũng hiện bảng của riêng trận đó. Bản `npm run play` không ghi gì.

- **Ghi những gì:** mỗi phát bắn (khoảng cách, đứng, chạy, ngồi, nhảy, ngắm hay không, ghìm hay không, viên thứ mấy, trúng đâu) và mỗi lần đấu súng. Phát nào không có địch gần tâm thì không tính vào tỉ lệ trúng.
- **Lưu ở đâu:** `dev/monitor-log/`, mỗi trận một file, không có tên người chơi, không lên GitHub. Xoá file nào thì mất trận đó.
- **Tỉ lệ thắng** chỉ tính khi hai bên cầm súng khác nhau và cùng loại (người với người, bot với bot). Số nhỏ bên cạnh là khoảng sai số.
- **Đổi số của súng** thì số liệu cũ của khẩu đó tự bị bỏ ra, trừ khi bật **Tính cả trước khi đổi số súng**.
- **Trận thử** (map test, bất tử, đạn vô hạn, kỹ năng không hồi, bot đứng yên) không được cộng, trừ khi bật **Tính cả trận thử**.
- **Chỗ thiếu súng:** ô càng hay gặp mà càng ít súng tốt thì điểm càng cao, là gợi ý cho súng mới.
- **So sánh súng:** chọn tối đa 4 súng để xem chung trên các biểu đồ và một bảng. Biểu đồ nào cũng có **Xem bảng số**.
- **So với:** chọn một lượt khác để xem trước và sau khi đổi số súng. Súng có dấu ★ là đổi rõ, hơn mức sai số.

**AI đánh giá:** nút **Phân tích bằng Claude** gửi bảng số đang lọc cho Claude Opus 5.6 rồi hiện nhận xét từng súng, đề xuất đổi số (chỉ hiện, không tự sửa), chỗ thiếu súng và lượt nên thử tiếp. Chỉ gửi chỉ số súng, số đếm, tên map và nhân vật; không gửi tên người chơi. Lời dặn cho AI nằm đầu `dev/review.js`. Bài viết lưu ở `dev/monitor-log/reviews/`, không lên GitHub.

- Cần đăng nhập Claude API một lần, tính tiền theo lượt: `ant auth login` (hoặc đặt `ANTHROPIC_API_KEY`), công cụ ant: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart. Xong thì chạy lại `npm run dev`. Không ghi khoá vào file trong repo.
- Không muốn dùng API: bấm **Chép số liệu cho AI** rồi dán vào claude.ai, hoặc nhờ Claude Code đọc `/dev/ai-brief` và lưu bài bằng `keep()` trong `dev/review.js`.

**Cho bot đánh thử:** chọn nhân vật, súng, bản đồ, số bot, có kỹ năng hay không, rồi bấm **Chạy**. Mỗi lần hồi sinh, bot đổi ngẫu nhiên nhân vật và súng trong danh sách đã chọn. Trận chạy nhanh trong tiến trình riêng (`dev/lab.js`, `dev/labmatch.mjs`), không xem trực tiếp được. Bot đi đứng như bot của game, còn bắn thì có giật, tản và tay run như người (`dev/hand.js`, dùng chung với `dev/balance.mjs`). Cách chúng chọn tư thế và nhận ra địch ở xa là số ước lượng, và chúng ít khi áp sát dưới 6 m, nên kết quả để so các súng với nhau, không thay được trận của người.

## Bố cục trang Dáng

- **Trên cùng:** đổi trang, nhân vật, súng, vào map test, trang súng và bản đồ.
- **Bên trái:** bốn tab, dưới cùng là dòng báo khớp có bị vặn không.
  - **Chỉnh dáng:** những thứ có số để chỉnh: tư thế, động tác. Thanh kéo và **Lưu vào game** ở bên phải.
  - **Góc nhìn:** những gì người chơi thấy: góc nhìn thứ nhất, tung skill, rồi góc nhìn thứ ba.
  - **Chỉ xem:** những thứ viết bằng code, không có thanh kéo: nạp đạn, bắn, trúng đạn. Cả phần **Tìm khớp bị vặn**.
  - **Chỉnh vùng trúng đạn:** chỗ nào trên người thì đạn ăn. Thanh kéo ở bên phải.
- **Giữa:** nhân vật, dưới là thanh thời gian, tốc độ phát, ngẩng cúi.

## Chọn và thêm nhân vật

Bấm ô có ảnh và tên ở trên cùng để mở bảng chọn. Gõ để tìm (không cần dấu), Enter lấy người đầu tiên, phím mũi tên để đi giữa các ô, hai nút ‹ › để xem lần lượt. Chấm đỏ là nhân vật đó còn số chưa lưu.

Danh sách nằm ở `dev/roster.ts`, trang Dáng và trang Skin dùng chung:

- **Nhân vật trong game:** tự hiện dưới vai trò của mình, không phải khai gì thêm.
- **Đang thử, có xương như người:** thêm một dòng vào `NEWCOMERS` trong `dev/newcomers.js` và màu vào `LOOK` trong `dev/trials.ts`.
- **Đang thử, không phải người (Meowchanic):** thêm một dòng vào `GUESTS` trong `dev/roster.ts` và cách dựng, động tác trong `dev/guests.ts`. Một nhân vật có thể có nhiều dạng (`forms`). Loại này chỉ xem, không có thanh kéo: `/dev/?agent=robot`, `/dev/?agent=meo`.

Ảnh trong bảng: mở `/dev/faces.html?agent=<mã>`, bấm ảnh để lưu, bỏ vào `public/agents/<mã>_face.webp`, hoặc `dev/cast/<mã>.webp` cho loại không phải người. Chưa có ảnh thì hiện chữ cái đầu.

## Xem nhân vật

Kéo chuột trái để xoay, cuộn để phóng to, kéo chuột phải để dời.

- **Súng**, **Ngẩng, cúi**: có ở cả hai tab, xem dáng phản ứng thế nào.
- Ở tab **Chỉ xem**, chọn **Nhìn từ** bên ngoài hay góc nhìn thứ nhất, chọn **Khi đang** làm gì, rồi bấm một nút ở **Diễn thử**.
- **Bắn**, **Nạp đạn**: mỗi súng nạp một kiểu: rút băng rồi kéo khoá nòng, nhét từng viên, kéo bơm... Thời điểm và chỗ đặt tay của từng súng nằm ở `SCRIPTS` trong `src/weapons/reload.ts`.
- **Trúng đạn, lăn ra chết**: giật theo hướng đạn, văng súng, ngã, lăn rồi nằm im. Chọn hướng ở **Bị bắn từ**. Bấm **Về dáng ban đầu** để đứng dậy. Kéo thanh thời gian để xem từng khoảnh khắc. Mỗi lần ngã khác nhau một chút: đầu quay bên nào, nằm ngửa hay sấp, súng rơi ra sao.
- Cú ngã đi theo đà di chuyển cộng với lực đạn: tiến thì chúi tới, sấp mặt trượt đi hoặc lăn; lùi thì ngồi phịch rồi ngửa ra; đi ngang thì đổ vai rồi lăn; chạy nhanh thì đi xa hơn; trượt thì ngả lưng trôi tiếp, chân đi trước; trên không thì bay theo đà rồi rơi xuống; đứng hoặc ngồi thì gục tại chỗ, ngã theo hướng đạn.
- **Hiển thị** (góc trên bên phải khung nhìn): vùng trúng đạn, khung xương, khung lưới, model nhìn từ xa, và các hiệu ứng viền đồng đội, viền địch, tàng hình, cường hoá, giáp, bị làm chậm.

Địa chỉ trang nhớ nhân vật và dáng đang xem, ví dụ `/dev/?agent=cuvo&move=ads`. Thêm `&tab=view` để mở tab **Chỉ xem**, `&tab=hit` để mở **Vùng trúng đạn**.

## Chỉnh dáng

1. Mở tab **Chỉnh dáng** hoặc **Góc nhìn**, chọn nhân vật.
2. Chọn một tư thế, một động tác hoặc một góc nhìn thứ nhất.
3. Chọn bộ phận ở bên phải rồi kéo thanh trượt. Nhân vật đổi theo ngay.
4. Bấm **Chỉ [nhân vật]** hoặc **Áp dụng cho tất cả** để lưu.
5. Đợi terminal báo đã build lại, rồi tải lại trang game.

### Tư thế và động tác

Mỗi cái có bộ số riêng, sửa cái này không đổi cái kia.

- **Tư thế:** Thả lỏng, Vác lên vai, Đeo sau lưng, Chống xuống đất, Đứng thủ, Ngắm, Ngồi, Ngồi ngắm.
- **Động tác:** Tiến, Lùi, Đi ngang, Chạy nhanh, Đi ngắm, Ngồi đi, Ngồi đi ngắm, Nhảy, Trượt, Vượt vật thấp, Vượt vật cao.
  Ở nhóm **Bước chân**, **Đi nhanh ← → chạy thật** kéo hết sang phải thì có lúc cả hai chân rời đất, gót hất về sau, gối đưa lên trước (`src/characters/gait.ts`). Lùi thì với mũi chân ra sau, đi ngang thì người vẫn hướng về trước, hai chân bước sang bên rồi khép lại, không bắt chéo. Mọi nhân vật đều dùng, ở Tiến, Lùi, Đi ngang và Chạy nhanh. Góc nhìn thứ nhất rung theo đúng nhịp chân này (`Soldier.steps`).
  Bốn dáng đầu là lúc đứng ở menu, phòng chờ và bục thắng; nhân vật tự đổi qua lại sau mỗi 8 tới 15 giây. Muốn một nhân vật chỉ dùng vài dáng thì tick ở mục **Dáng … dùng ở menu, phòng chờ** ngay dưới danh sách; tick là lưu luôn. Chỉ tick một dáng thì nó đứng yên dáng đó. Trong trận, người đứng yên luôn dùng **Đứng thủ**. Súng ngắn hơn 0,8 m (SMG, PDW) không chống xuống đất trong game vì tay không với tới nòng.
- **Vượt vật thấp, Vượt vật cao:** có ở cả **Chỉnh dáng** (nhìn từ ngoài) và **Góc nhìn** (thứ nhất). Thanh **Vật cao**, **Vật dày** dưới hình đổi vật cản (`/dev/?move=vaultHigh&h=1.1&d=0.6`); đường đi lấy từ đúng luật của game (`shared/mantle.js`), nên vật quá cao thì nhân vật bị chặn lại, vật quá dày thì trèo lên đứng trên mặt, như trong trận. Tới 0,55 m dùng số Vật thấp, từ 0,8 m dùng số Vật cao, ở giữa thì pha hai bộ; dòng chữ trên hình cho biết đang dùng bộ nào. **Nhanh ← → chậm** đổi thời gian vượt thật trong game. Giới hạn cao, dày nằm ở `MANTLE` trong `shared/config.js`.
- **Góc nhìn thứ nhất:** Cầm súng, Đưa lên ngắm, Cầm súng chạy nhanh, Cầm súng trượt. Đây là tay súng của chính người chơi, dùng chung cho mọi khẩu; súng lục tự lệch đi một chút. Chấm trắng là tâm màn hình.
  **Nhìn xuống bụng, chân** và **Bụng, chân khi trượt** là thân của chính người chơi, thấy khi cúi xuống hoặc trượt. Kéo lên, xuống trong khung hình để ngẩng, cúi; ô **Khi đang** chọn chân đang đứng, chạy, ngồi hay nhảy. Dáng chân lấy từ động tác tương ứng, nên sửa **Tiến** thì chân ở đây cũng đổi.
- **Cầm súng lục, treo súng chính:** nút ở thanh dưới hình. Bật lên thì mọi tư thế, động tác đều cầm súng lục và súng chính treo ở hông; giữ nguyên khi đổi nhân vật và sau khi lưu.
- **Vai trái (Caps Lock):** nút ở thanh dưới hình, chuyển súng sang vai bên kia ở mọi tư thế, cả góc nhìn thứ nhất. Dáng vai trái là ảnh gương của vai phải nên chỉ phải chỉnh một lần. Lúc chuyển viết ở `src/characters/side.ts`.
- **Góc nhìn thứ ba:** Khi thả ngắm, Khi ngắm, Xem đồng đội (`/dev/?cam=hip`, `aim`, `watch`). Kéo gần xa, trái phải, cao thấp; giữ chuột phải trên hình để ngắm thử, kéo chuột để xoay, Bấm **Lưu cả ba góc** để ghi `src/camera.json`, dùng chung cho mọi nhân vật.
- **Đổi súng** (trong Động tác, `/dev/?move=change`): treo súng chính ở hông đối diện, rút súng lục, rồi đổi ngược lại, chạy lặp. Kéo thanh nào thì hình dừng ở lúc thấy rõ chỗ đó; bấm **Phát** để chạy tiếp. Tab **Chỉ xem** cũng có nút **Đổi súng** để xem lúc đang chạy, ngồi, ngắm. Lúc bắn được sau khi đổi súng do tay súng góc nhìn thứ nhất quyết định, không theo thanh thời gian ở đây.
- **Tung skill:** tay trái khi dùng Q, E, C, X và ném lựu đạn (G), nhìn từ góc thứ nhất. Mỗi nút một bộ số. Người chơi khác chưa thấy động tác này.

| Nhóm | Có ở | Chỉnh |
| --- | --- | --- |
| Chân | tư thế, động tác | Dang rộng, chân trước chân sau, hạ thấp người, đẩy hông |
| Thân | tư thế, động tác | Ngả trước, xoay vai |
| Súng | tư thế, động tác | Vị trí, dựng nòng lên (kéo sang trái, tới gần thẳng đứng) hoặc chúc xuống, quay nòng, lật nghiêng |
| Một tay, hai tay | Tiến, Lùi, Đi ngang, Chạy nhanh, và Cầm súng chạy nhanh ở góc nhìn thứ nhất | Cầm súng bằng hai tay hay một tay; khi một tay thì chỉnh tay trái vung mạnh, xoè ra, gập khuỷu (nhìn từ ngoài) hoặc đưa lên cao (góc nhìn thứ nhất) |
| Khuỷu tay | tư thế, động tác | Hai khuỷu xoè ra |
| Súng chính ở hông | tư thế, động tác | Khi cầm súng lục: súng chính lệch thêm bao nhiêu so với chỗ treo đặt ở Đổi súng, để không đâm vào đùi lúc ngồi, trượt, nhảy. 0 là giữ nguyên chỗ treo |
| Đầu | tư thế, động tác | Nghiêng, cúi, quay, đưa sang bên, rụt cổ, vươn ra |
| Chỗ để súng | Vác lên vai, Đeo sau lưng, Chống xuống đất | Vị trí, dựng hoặc chúc nòng, nghiêng, xoay quanh nòng. Báng súng tự chạm đất ở dáng chống |
| Tay phải, Tay trái | ba dáng trên, với tay không cầm súng | Vị trí tính từ vai (hoặc từ đầu nòng khi chống súng), hướng bàn tay |
| Thời gian, Súng treo ở hông, Tay kia né súng, Chỗ rút súng lục | Đổi súng | Cả động tác dài mấy giây; vị trí, độ nghiêng, xoay của súng chính lúc treo; tay kia vòng ra ngoài bao xa, cao, khuỷu nâng bao nhiêu để súng lọt vào phía trong; vị trí và độ nghiêng của súng lục lúc rút |
| Bước chân | động tác đi, chạy | Sải dài, nhấc cao, người nhún, lắc hông, xoay hông theo hướng đi (1 là mức gốc) |
| Bàn chân | Nhảy, Trượt | Đưa ra trước, nhấc lên, chân trái cao hơn, chúc mũi chân |
| Vị trí súng | góc nhìn thứ nhất | Vị trí, dựng nòng lên (kéo sang trái, tới gần thẳng đứng) hoặc chúc xuống, quay nòng, nghiêng, nhún khi đi. **Đưa lên ngắm** chỉ có đẩy ra xa và nhún, để kính luôn trúng tâm |
| Bụng và chân | hai mục nhìn thân ở góc nhìn thứ nhất | Đẩy người ra trước, nâng lên, ngả ra sau. Đẩy ra trước quá thì thấy lỗ cổ áo |
| Cánh tay | góc nhìn thứ nhất | Hai khuỷu xoè ra, vai hạ thấp |
| Tay tung | Tung skill | Vị trí tay lúc vươn xa nhất, rời khỏi súng bao nhiêu, cả động tác dài mấy giây |
| Bàn tay | Tung skill | Ngửa, quay, lật bàn tay, khuỷu xoè ra |
| Súng khi tung | Tung skill | Hạ xuống, dựng hoặc chúc nòng, quay, nghiêng |

**Chạy một tay, nòng chỉ lên trời:** chọn **Chạy nhanh**, vào **Một tay, hai tay** kéo hết sang phải, rồi vào **Súng** kéo **Dựng nòng** sang trái tới khoảng -1.45. Muốn cầm hai tay thì kéo thanh đầu về 0; hai thanh không phụ thuộc nhau. Khi ngắm, ngồi, nhảy, trượt, nạp đạn hoặc bắn, tay trái tự về súng; nạp đạn và bắn còn tự hạ nòng xuống ngang. Tay súng của chính người chơi có bộ số riêng: làm tương tự ở **Cầm súng chạy nhanh**, thanh dựng nòng nằm trong **Vị trí súng**.

Ở góc nhìn thứ nhất, kéo chuột để xoay quanh tay súng, cuộn hoặc kéo **Phóng to** để nhìn gần hay xa, kéo chuột phải để dời, **Về góc trong game** để trở lại. Khung sáng là phần người chơi thấy, ẩn đi khi đang xoay. Xoay và phóng to không đổi gì trong game.

Ở **Tung skill**, thanh thời gian dừng sẵn ở chỗ tay vươn xa nhất để dễ chỉnh. Bấm **Phát** để xem cả động tác. Mỗi nhân vật có skill khác nhau, nên thường lưu bằng **Chỉ [nhân vật]**; **Áp dụng cho tất cả** đổi cùng phím đó của mọi nhân vật.

Dưới khung nhìn là thanh thời gian: **Phát** / **Dừng** (hoặc phím cách), kéo thanh để tua tới đúng lúc cần xem. Khi dừng, thanh trượt vẫn đổi dáng ngay. Bắn, nạp đạn, tung skill, ngã cũng tua được; tích **Lặp lại** để chạy liên tục.

Khi hai động tác xảy ra cùng lúc, game pha các bộ số:

- Đi chéo là pha giữa Tiến (hoặc Lùi) và Đi ngang. Đi ngang trái và phải dùng chung một bộ số.
- Vừa ngắm vừa nhảy hoặc trượt: súng, tay, đầu theo **Ngắm**; thân và chân theo **Nhảy** hoặc **Trượt**.

### Kết liễu

Tab **Kết liễu** (`/dev/?tab=finish`): nhân vật đang chọn hạ một người khác. Trong trận bấm V khi ở sau lưng địch. Bảng debug có **Địch quay lưng (F6)** và **Bị bot kết liễu** để thử cả hai phía.

- Chọn **Hành động** ở ô sổ xuống. Hiện có hành động 1: khoá cổ, đâm từ sau lưng.
- Mỗi thanh trượt là thời gian của một đoạn, tính bằng giây. Kéo thì hình dừng ở cuối đoạn đó, thả ra thì diễn lại.
- **Giữ góc thứ ba sau khi nắm súng**: 0 là về góc nhìn thứ nhất ngay khi tay chạm súng.
- Lưu **Chỉ nhân vật này** hoặc **Tất cả nhân vật** (thay luôn số riêng của người khác, có hỏi lại).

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
- Lưu một dáng có hitbox (13 động tác và hai dáng vượt) thì trang hỏi có cập nhật hitbox theo không. **Cập nhật hitbox:** đo lại các động tác vừa sửa. **Giữ hitbox cũ:** chỉ lưu dáng. **Chưa lưu nữa:** không lưu gì.
- Chỉ lưu được từ trình duyệt trên chính máy đang chạy dev.

## Chỉnh vùng trúng đạn

Ở tab **Vùng trúng đạn**, các khung màu là chỗ đạn ăn: đầu là hình cầu; cổ, ngực, bụng là hình hộp; cánh tay, cẳng tay (kể cả bàn tay), đùi, cẳng chân, bàn chân là khối thon nằm giữa hai khớp, mỗi bên một khối. Áo choàng và đồ đeo sau lưng không tính.

1. Chọn nhân vật, rồi chọn động tác ở **Vùng của tư thế**. Mỗi động tác trong 13 động tác có bộ số riêng, nhân vật làm luôn động tác đó.
2. Bấm **Dừng** để giữ nhân vật đứng im, kéo thanh thời gian để xem chỗ nào lòi ra ngoài.
3. Kéo thẳng trên nhân vật: chấm to ở giữa để dời một phần, chấm trắng ở mép để đổi kích thước (mép đối diện đứng yên), hoặc ở hai đầu khối tay chân để dời từng đầu. Dời tay chân thì cả vòng bước dời theo. Nhìn thẳng từ trước, bên hông hoặc trên xuống thì dễ kéo nhất. Hoặc chọn phần người ở bên phải rồi kéo thanh.
   Mỗi phần có vị trí và kích thước riêng, không kéo theo phần khác. Trái, phải tính theo phía của nhân vật. **Chép sang …** làm tay hoặc chân bên kia đối xứng y hệt.
4. **Bắn thử:** bấm vào nhân vật, ngoài các chấm. Trang báo trúng phần nào, mất bao nhiêu máu theo súng đang chọn, và báo khi vùng chưa phủ tới người hoặc rộng hơn người.
5. Lưu bằng **Chỉ [nhân vật]** hoặc **Áp dụng cho tất cả**.

- Phòng tập dùng số mới ngay, vì trận do server của `npm run dev` tính. Server chạy bằng `npm run play` thì phải tắt rồi chạy lại.
- Giữa hai phần có khe hở thì đạn lọt qua đó không trúng. Chồng lên nhau thì tính phần đạn gặp trước.
- Vùng đi theo động tác, hướng chạy và ngẩng cúi, chuyển dần từ động tác này sang động tác kia như dáng người. Tay chân đi theo từng bước chân: server đếm nhịp bước, gửi cho mọi máy, nên chân đang thấy ở đâu thì đạn trúng ở đó.
- **Đo lại tự động cho mọi nhân vật:** đo mọi động tác từ dáng thật rồi lưu. Số kéo tay bị thay, trừ chỗ và cỡ của đầu khi đứng.
- **Lúc vượt vật cản và lúc kết liễu:** vùng chạy theo từng lúc của động tác. Số ở `shared/hitvault.json`, do máy đo, không chỉnh tay.
- Sửa thẳng `src/pose.json` mà không qua trang này thì `npm test` báo động tác nào chưa quyết định hitbox.
- Đạn xuyên qua khung tay vào ngực, bụng, chân hoặc đầu thì tính phần phía sau, không tính tay.
- Vùng rộng hơn thì nhân vật đó dễ trúng đạn hơn. Cho số riêng từng con là đổi cân bằng game.
- Mỗi phần mất bao nhiêu máu nằm ở `PARTS` trong `shared/config.js`; đầu nhân theo số `head` của từng súng.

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

### Tay ở góc nhìn thứ nhất

Mọi nhân vật dùng chung một đôi tay (`public/agents/arms.json`). Khác nhau chỉ ở một ảnh skin: `public/agents/<mã nhân vật>_arm.webp`. Súng mới chỉ cần khớp với đôi tay này một lần. Đổi màu skin ở trang này thì tay đổi theo khi lưu.

Skin tay cho nhân vật mới, chọn một trong hai cách:

- **Khai màu:** thêm một dòng vào `LOOKS` trong `art/arms.py` (màu ống tay theo từng đoạn, vòng, găng, cổ găng), rồi chạy `python art/arms.py <mã>`. Vị trí trên tay: 0 là vai, 1 là khuỷu, 2 là cổ tay.
- **Tự vẽ:** vẽ đè lên khung `art/arms_guide.png`, lưu ảnh vuông 1024 thành `<mã>_arm.webp`. Chỗ trong suốt một nửa là da trần, chỗ đặc là vải. Chạy lại `python art/arms.py` không kèm mã sẽ vẽ lại mọi nhân vật có trong `LOOKS`, đè lên ảnh tự vẽ của họ.

Hai tay là ảnh gương của nhau, dùng chung một ảnh. Sửa hình dạng tay ở `art/arms.mjs`, rồi chạy `node art/arms.mjs`.

Ảnh nằm ở `public/agents/skins/`, tên và skin đang dùng nằm ở `src/skins.json`. Khi commit phải kèm cả hai.

## Kiểm tra vặn

Dòng dưới cùng bên trái báo ngay nếu dáng đang xem có khớp bị xoắn quá mức. Trong tab **Chỉ xem**, **Quét con này** hoặc **Quét tất cả** chạy thử mọi tư thế, động tác và góc nhìn thứ nhất, kể cả lúc chuyển động tác, nạp đạn, ngẩng và cúi, rồi liệt kê:

- khớp xoắn quá giới hạn,
- xương xoay giật trong 1 khung hình,
- hai bàn chân xuyên nhau.

Bấm vào một dòng để mở đúng chỗ đó ở tab **Chỉnh dáng** hoặc **Góc nhìn**. Quét cũng tính cả số chưa lưu, nên hãy quét lại sau khi kéo mạnh tay. Giới hạn của từng khớp nằm ở đầu `dev/twist.ts`. Công cụ không phát hiện được súng hay áo xuyên vào người.

## Phòng tập

`/?try=loi` vào thẳng trận Đấu đội, bot đứng yên và trận không kết thúc.

| Tham số | Giá trị |
| --- | --- |
| `try` | `loi`, `bong`, `cuvo`, `ung`, `voithep`, `role`, `hoaho`, `suong`, `sen`, `cong` |
| `map` | `dunes`, `toscana`, `toscana_blocks` (mặc định), `medina`, `lagoon`, `cloister`, `rift`, `yard` (Sân Thử) |
| `bots` | 0 đến 11, mặc định 3 |
| `mode` | `guns` để vào chế độ Đấu súng, mặc định là Đấu đội |

Ví dụ: `/?try=sen&map=medina&bots=5`. Không ghi `map` thì vào Toscana khối (`toscana_blocks`).

### Map test: một chỗ cho mọi nhân vật

`/?try=<mã>&map=yard`, ví dụ `loi`, `so7`, `robot` (Meowchanic). Bảng "Map test" bên phải giống nhau cho mọi người: chọn nhân vật (kể cả nhóm "Đang thử"), súng, các ô bật tắt và nút như mục "Bảng debug" dưới đây. Đổi sang Meowchanic hay đổi về thì trang tải lại vài giây, vẫn đứng đúng chỗ cũ.

**Số 7 ăn mừng:** chạy nhanh rồi nhảy thì Số 7 xoay nửa vòng trên không còn camera vòng ngược lại ra sau lưng, thấy số áo lúc nó đáp đất dang chân và hô "siuuu", xong tự về góc cũ. Bắn, ngắm hoặc bấm phím mới là thoát ngay. Code ở `dev/siuu.ts`, tiếng hô do `dev/siuvoice.js` tự tổng hợp, không thu của ai. Trong lúc đó không nhận sát thương nào, kể cả rơi cao; đạn trúng vẫn báo trúng nhưng 0 sát thương. Hitbox đi theo cả động tác, bật "Hiện vùng trúng đạn" là thấy. Chỉ người chơi thấy hình của mình, người khác vẫn thấy nhảy thường. Số đo hitbox của Số 7 và Số 10 ở `dev/hit-trials.json`, không lẫn vào `shared/`; nút đo lại hitbox ở tab "Vùng trúng đạn" đo luôn Số 7 và Số 10, xong thì chạy lại `npm run dev`.

Meowchanic chạy riêng trên máy, chưa qua server, nên có hai chỗ bị mờ: "Trận không kết thúc" (vốn không có giờ) và "Bị bot kết liễu" (chưa có động tác). Bỏ tick "Bot đứng yên" thì bot đi lại hoặc bắn trả. Mục "Riêng Meowchanic" ở cuối bảng có giáp, nhiệt, góc nhìn, tay súng, thả rơi. Bảng ở `dev/panel.ts`.

### Trường bắn trong Sân Thử

`/?try=loi&map=yard&range` vào thẳng vạch bắn; bỏ `range` thì bấm F7. Bảng "Trường bắn" chỉ hiện ở map `yard`.

- **Nhân vật, súng:** đổi ở bảng "Map test", súng nào cũng cầm được; Meowchanic chỉ có minigun.
- **9 bia** cách vạch 5, 10, 15, 20, 25, 30, 40, 50, 60 m, mỗi bia 9 vòng, mỗi vòng 5 cm, tâm 9 điểm.
- **Phòng tối:** nút "Phòng tối" hoặc F9, vào thẳng bằng `/?try=loi&map=yard&dark`. Làn bắn được bịt kín và tắt nắng để nhìn rõ lửa đầu nòng, tia đạn, vết trúng; tường chặn người và đạn. Bật thì về vạch bắn. Tường phòng chắn một bên dãy tường tập vượt, nên tắt đi khi thử vượt tường. Code ở `dev/darkroom.ts`.
- **Bảng tính:** độ toả tâm lúc này và bề rộng của nó ở bia vừa bắn, bề rộng cụm đạn, dame thân và đầu ở từng khoảng cách, số phát và thời gian để hạ 150 máu. F8 xoá điểm.

Vị trí bia, kích thước phòng tối và cách tính ở `dev/targets.js`, hình và bảng ở `dev/range.ts`. Bia chỉ có trong trang dev, không nằm trong map.

### Bảng debug

Bảng hiện trong mọi trận của bản dev. Bấm Esc để có chuột mà dùng bảng.

| Phím | Việc |
| --- | --- |
| F2 | Thu gọn, mở bảng |
| F3 | Kéo địch là bot tới trước mặt |
| F4 | Hồi đầy máu |
| F6 | Kéo địch là bot tới gần, đứng quay lưng, để thử kết liễu (V) |

- **Bật, tắt:** bất tử, đạn vô hạn, kỹ năng không hồi, bot đứng yên, trận không kết thúc, hiện vùng trúng đạn, hiện khối va chạm. Trình duyệt nhớ lựa chọn cho lần sau.
- **Bấm một lần:** đầy chiêu cuối, hạ hết địch là bot, thêm hoặc bớt bot, đổi nhân vật ngay.
- **Số liệu:** fps, ping, mức đồ hoạ, lệnh vẽ, tam giác, vị trí, hướng nhìn.

Ai cùng mạng LAN mở trang dev cũng dùng được các lệnh này, nên đừng dùng bản dev để chơi thật.

## Xem súng và bản đồ

- Súng: `/dev/guns.html?guns=ar,smg&mode=views`. `mode` là `views` (nhiều góc), `fp` (góc nhìn thứ nhất) hoặc `rig` (các bước chuyển động). Thêm `ads=1` để ngắm, `agent=sen` để đổi tay.
- Bản đồ: `/dev/maps.html?id=dunes&q=mid`. `q` là `low`, `mid` hoặc `high`. Kéo chuột để nhìn, W A S D để bay. Có nút **Hiện lưới tam giác**, và với Toscana có hai nút **Bản của Toàn** / **Bản khối** để đổi qua lại tại chỗ. Trong console còn có `view([x,y,z],[x,y,z],fov)`.

## Các file

| File | Việc |
| --- | --- |
| `src/pose.json` | Số đang dùng trong game: `all` là số chung, `own` là số riêng từng nhân vật |
| `src/characters/soldier.ts` | Đọc số và dựng dáng |
| `src/characters/fall.ts` | Động tác trúng đạn, lăn ra chết. Lực đạn, ma sát ở đầu file (`JOLT`, `BRAKE`). Tư thế theo giây nằm ở `crumple` và các bảng sau nó: `TRIP`, `PRONE` (tiến), `SIT` (lùi), `LURCH` (ngang), `GLIDE` (trượt), `FLY` (trên không), `LOW` (ngồi) |
| `src/characters/execute.ts` | Động tác kết liễu của cả hai người. Mốc của động tác gốc là `STRUCK`, `FREE`, `DONE`; tư thế theo giây ở `STANCE`; hướng tay ở `ELBOW`, `RAISED`, `STAB`; chỗ súng treo trước ngực ở `HUNG`. Con dao ở `src/weapons/knife.ts`. |
| `src/weapons/viewmodel.ts` | Tay súng góc nhìn thứ nhất |
| `src/characters/sleeves.ts` | Tải đôi tay chung và ảnh skin tay |
| `art/arms.mjs`, `art/arms.py` | Dựng đôi tay chung; vẽ skin tay |
| `dev/pose-first.json` | Số gốc, dùng cho nút về số gốc |
| `dev/tune.ts` | Thanh trượt, khoảng kéo và tên của từng số |
| `shared/hitbox.json` | Số của vùng trúng đạn: `all` là số chung, `own` là số riêng |
| `shared/hit.js` | Tính viên đạn trúng phần nào; server và máy người chơi dùng chung |
| `shared/hitvault.json` | Vùng trúng đạn lúc vượt vật cản và kết liễu, chỗ của từng khớp tay chân theo bước chân (cm), và dấu của dáng mà từng vùng thuộc về |
| `shared/gait.js` | Nhịp bước chân, dùng chung cho server và hình |
| `dev/fit.ts`, `dev/posesum.js` | Đo vùng trúng đạn từ dáng thật; dấu để biết dáng đã đổi |
| `dev/hits.ts`, `dev/hitrange.js` | Thanh kéo vùng trúng đạn; khoảng kéo và kiểm tra số |
| `dev/drag.ts` | Các chấm kéo thả trên vùng trúng đạn |
| `dev/hit-first.json` | Số gốc của vùng trúng đạn |
| `dev/savehit.mjs` | Kiểm tra số, ghi `shared/hitbox.json` và `shared/hitvault.json` |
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
| `shared/execute.json`, `shared/execute.js` | Thời gian từng đoạn khi kết liễu: `all` là số chung, `own` là số riêng; tên hành động, khoảng kéo, kiểm tra số |
| `dev/finish.ts`, `dev/duel.ts`, `dev/saveexecute.mjs` | Thanh kéo của tab Kết liễu; cảnh hai người; ghi `shared/execute.json` |
| `src/camera.json` | Chỗ đứng của camera góc nhìn thứ ba, tính bằng mét từ mắt nhân vật |
| `dev/camera.ts`, `dev/camrange.js`, `dev/savecamera.mjs` | Thanh kéo camera; khoảng kéo và số gốc; kiểm tra và ghi `src/camera.json` |
| `dev/shapes.ts` | Vẽ vùng trúng đạn và khối va chạm |
| `dev/start.mjs` | Lệnh `npm run dev` |
| `server/debug.js` | Lệnh debug phía server |

Muốn đưa dáng mới cho người khác thì commit `src/pose.json` và `src/stands.json`; vùng trúng đạn thì `shared/hitbox.json` và `shared/hitvault.json`.

### Thêm một chỉ số

1. Thêm số vào mọi bộ cần có nó trong `src/pose.json` (cả `all` lẫn `own`) và `dev/pose-first.json`.
2. Dùng số đó trong `update()` của `src/characters/soldier.ts`, hoặc `src/weapons/viewmodel.ts` nếu là góc nhìn thứ nhất.
3. Thêm một dòng vào `GROUPS` trong `dev/tune.ts`.
4. Chạy `npm test`; `test/pose.test.js` báo nếu có bộ bị thiếu số.

## Khi gặp lỗi

| Hiện tượng | Cách xử lý |
| --- | --- |
| Lưu rồi mà game không đổi | Đợi terminal báo đã build lại rồi tải lại trang. Nếu báo lỗi build thì sửa lỗi trước |
| Báo "Chỉ lưu được từ máy đang chạy dev" | Mở trang bằng `localhost` trên máy đang chạy dev, không dùng địa chỉ LAN |
| Báo "Số không hợp lệ" | Trang đang mở là bản cũ. Tải lại trang |
| Không thấy bảng debug | Kiểm tra đang ở cổng của `npm run dev` (5173), không phải 8080 |

## Nhân vật thử

"Số 7" và "Số 10" (nhóm "Đang thử") có ở `/dev/` và trong map test (đánh như Volt), khai báo trong `dev/newcomers.js`, chưa chọn được trong game. Thân và mặt lấy từ Universal Base Characters của Quaternius (CC0, https://quaternius.com); tóc, áo, quần, giày dựng trong `art/agentseven.py`. Muốn dựng lại thì tải gói miễn phí, rồi đặt `SEVEN_BODY` trỏ tới `Male.glb`. Hai người dùng chung cách dựng, khác nhau ở bảng `SEVEN` và `TEN` cuối file; Số 10 thấp hơn (1,66 m, Số 7 là 1,82 m, tính cả tóc) nên hitbox cũng thấp theo.

## Súng thử

Ở `/dev/`, cuối danh sách súng có mục "Mới: ...". Trong trận thử thì thêm `&gun=<mã>`, súng thử hiện thay cho khẩu nó định thế chỗ, với số liệu riêng: `/?try=sen&map=yard&gun=smg2`. Người khác và bot vẫn dùng khẩu cũ với số cũ. Tên, số liệu và khẩu nó thế chỗ ở `dev/trialguns.js`, model ở `dev/guns_new/`; người chơi thật không thấy. Cách đặt tên: chữ L (Luke, người làm), một chữ riêng của khẩu đó (không khẩu nào trùng), rồi số bản; số bắt đầu từ 1, mỗi lần được yêu cầu sửa bất kỳ gì ở khẩu đó thì tăng một quãng bất kỳ từ 1 đến 10 (ví dụ LR-3 lên LR-10), đến khi được duyệt vào game thì giữ luôn tên lúc đó. Đã dùng: R (`ar2`), A (`ar3`), S (`smg2`). Không đặt biệt danh.

`smg2` (LS-20, thử thay V9 Ong Vàng) dựng từ "Cyberpunk light auto gun" (https://sketchfab.com/3d-models/cyberpunk-light-auto-gun-4a87c7587a824786a7e8eda2036e0665) của Léonard_Doye (Leoskateman), giấy phép CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Đã sửa: thân thấp và thon hơn, tay cầm dốc hơn, báng nhỏ lại, băng đạn ngắn lại; bỏ hai tay cầm bên, thước ngắm và biểu tượng; thêm hai nòng, ray, kính ngắm; sơn lại toàn bộ. Phải giữ dòng ghi tên này khi dùng. File gốc không nằm trong repo; dựng lại bằng `blender -b --factory-startup -P art/smg2.py -- <light-auto-gun.glb>`.

`ar3` (LA-15, thử thay KR-7 Diều Hâu, `/?try=loi&map=yard&gun=ar3`) dựng từ "Sci-Fi AK Rifle gameready (Free)" (https://sketchfab.com/3d-models/sci-fi-ak-rifle-gameready-free-2d0d3410970d49c6865d00be15048f72) của Egor Likhachev, dựng theo bản vẽ của Eldar Safin (https://www.artstation.com/ravenor), giấy phép CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Đã sửa: băng đạn cong thành thẳng và ngắn, ốp tay, nòng và phần trên ngắn, thấp lại; bỏ thước ngắm, chữ, biểu tượng ngọn lửa và hơn chục chi tiết nhỏ; thêm đầu nòng, ray, kính ngắm, đế băng đạn; sơn lại toàn bộ. Phải giữ dòng ghi tên này khi dùng. File gốc không nằm trong repo; dựng lại bằng `blender -b --factory-startup -P art/ar3.py -- <sci-fi-ak.glb>`.

## Cân bằng súng

`node dev/balance.mjs` gộp mọi yếu tố của súng thành một điểm: tỉ lệ thắng khi đấu tay đôi với các súng chính, 50 là cân bằng. Nó cho tay giả giống người bắn hàng trăm trận ở 4, 9, 18, 32 và 50 m bằng đúng công thức giật và tản của game. Thử số mới mà không đụng game: `node dev/balance.mjs smg.dmg=22 br.free.up=0.6`. Xem từng yếu tố của một súng đáng bao nhiêu điểm: `node dev/balance.mjs yeuto=ar` (khoảng nửa phút). Tỉ lệ các khoảng cách (`FIGHTS`) và tay người (`HAND`) là ước lượng, đến khi có số liệu từ trận thật.

Vai trò: súng trường ở mức trung bình, đều mọi cự ly. Tiểu liên rút, ngắm và xả đạn nhanh, bù lại yếu và tản ở xa. Súng máy đạn mạnh, băng to, bắn nhanh ngang súng trường, nhưng rút, ngắm và đi chậm hơn. Súng thiện xạ nằm giữa súng trường và bắn tỉa.

Số của súng trong game ở `WEAPONS` trong `shared/config.js`; `draw` (giây rút súng), `aim` (giây đưa kính lên mắt), `walk` (tốc độ đi khi cầm) bỏ trống thì lấy ở `HANDLING`.

## Tay nữ (thử)

Ở tab "Góc nhìn", nút "Tay nữ (thử)" đổi đôi tay chung sang đôi thon hơn (`public/agents/arms_f.json`, dựng cùng lúc với đôi chung bằng `node art/arms.mjs`). Hai đôi chung xương, chung ảnh và chung chỗ nắm súng. Trong game mọi người vẫn dùng đôi chung.

## Meowchanic và robot Tuna Can (thử)

Một nhân vật ở nhóm "Đang thử" như Số 7: có tên, vai trò, máu, bốn chiêu, nội tại, combo trong `dev/meowchanic.js`, nhưng game không thấy nên chưa chọn được. Tên, câu nói và mô tả chiêu sửa ở file đó; số của chiêu ở `dev/robotkit.js`.

Thử trong map test Sân Thử: `/?try=robot&map=yard`, hoặc bấm "Vào map test" khi đang xem hai nhân vật này ở `/dev/`. Chưa có gì trong game: chạy trên máy mình, không qua server, nên không có người chơi khác. Có ba bia người đi qua lại để thử, máu bằng đúng nhân vật thật; nút "Bia bắn trả" cho họ bắn robot.

- Bấm vào hình để lái: W A S D đi, giữ chuột trái bắn minigun, giữ chuột phải zoom, G bắn rocket (nạp 6 giây một quả). Esc để thả chuột.
- Ngồi trong robot thì chuột chậm và nặng: chuột chỉ kéo vòng vàng nhỏ, robot lấy đà rồi quay theo, tối đa 110 độ mỗi giây (thanh "Xoay" để chỉnh). Nhảy ra ngoài thì chuột về bình thường.
- Bảng "Hai tay súng" bên phải: kéo để đặt hai tay gần xa, cao thấp, chụm hay tách, to nhỏ; hai tay đối xứng nhau. "Lưu" ghi vào `dev/robot.json`.
- Space để nhảy, cao 0,85 m (người thường 1,2 m). Vừa đi vừa nhảy vào tường thì trèo qua: tường cao tới 1,2 m (người thường 1,5 m), chậm hơn người 1,7 lần. Chân trái đạp lên tường trước, hai ống sau lưng phụt lửa; súng chếch lên lúc trèo nên đạn cũng chếch theo.
- Rơi: người thường không mất máu tới 3 m, sau đó mỗi mét mất 12; robot mất từ 2,5 m (9 giáp), sau đó mỗi mét 18, tức gấp 1,5. Mức của người thường là `FALL` trong `shared/config.js`, dùng chung với game; số của robot nằm trong `dev/robotmove.js`.
- Thử vượt ở dãy tường ghi sẵn độ cao và độ dày của Sân Thử. "Thả rơi" ở bảng bên phải thả robot từ độ cao đã chọn.
- Cần xanh nghiêng theo W A S D, cần đỏ nghiêng theo chuột và nhún xuống khi bấm chuột.
- Hai đồng hồ hiện nhiệt và giáp bằng % ở giữa mặt; kim gắn lò xo nên rơi từ trên cao xuống thì văng rồi rung một lúc (`swing`, `jolt` trong `dev/robot.ts`).
- V hoặc nút "Nhìn từ ngoài": xem robot từ sau vai. Khi chưa giữ chuột thì kéo để xoay quanh, lăn để xa gần, bấm một cái để lái. Tâm ngắm nằm đúng chỗ đạn sẽ trúng.
- Vai, hai tay và nòng súng va chạm với tường riêng, rộng hơn chân: bảng `POSTS` trong `dev/robotmove.js`. Chúng chỉ tính từ 1,22 m trở lên để robot vẫn áp sát được tường thấp mà trèo. Chỗ hẹp quá thì robot không xoay được mà đứng nguyên.
- Chín đèn sau bệ rocket sáng dần khi đang nạp; đủ chín đèn là bắn được.
- Tiếng robot: `dev/robotsound.ts`, 22 bản thu trong `dev/robot_sfx/`, chỉ trang này dùng; bước chân là hai tiếng tiếp đất có sẵn của game phát chậm lại. Ngồi trong khoang thì mọi thứ nhỏ và nghẹt hơn, trừ tiếng báo: bảng `SEAT` (trong) và `OPEN` (ngoài). Bảng `CUTS` ghi mỗi tiếng lấy đoạn nào và to bao nhiêu (`loud`), `LOOPS` là tiếng kéo dài. Tiếng bắt đầu sau lần bấm chuột hoặc phím đầu tiên, chỉnh to nhỏ ở thanh "Tiếng". Tất cả từ freesound.org, đều CC0; số là mã ở `freesound.org/s/<mã>`: SamsterBirdies (burst 560508), pgi (fire 98331, step 211957), Taylor_Pro_Sounds (motor 210333), Qvantor (overheat 881270, hum 883854, shatter 886832), Jarusca (rocket 521377), Alxy (lock 189327), JoontheFloof (servo2 740245), nuckan (hydraulic 212941), brunoboselli (steam 457294), LilMati (shield 702771), Roxis_Boy (chain 401622), JeffPearson (clang 850040), kev_durr (sparks 396470), midimagician (flames 249418), deleted_user_3656686 (glass 418194), buzzsaw08 (alarm 532946), PatrickLieberkind (down 207321), craigsmith (blast 438522), xkeril (debris 703247).
- Đạn minigun tản quanh tâm; vòng nét đứt giữa màn hình là vùng tản. Cách 20 m lệch tối đa: đứng yên 28 cm, ngắm 18 cm, trụ chân 6 cm; đang đi thì rộng dần tới 2,2 lần (62 cm), vừa đi vừa ngắm 31 cm, nhảy lên cũng rộng như đi hết tốc độ. Giữ Shift thì robot trụ chân (0,35 giây): đạn gọn nhất, bắn 60 viên mới quá nhiệt, ít giật, nhưng không đi hay nhảy được và xoay chậm một nửa. Nhả ra 0,5 giây mới đi lại được. Số ở `GUN` trong `dev/minigun.js` và `BRACE` trong `dev/robotmove.js`.
- Đang ngắm thì robot đi chậm còn 60%, bằng mức chậm của người thường khi ngắm.
- Minigun không hết đạn. Nòng quay đủ 1 giây mới bắn, nhả ra thì 2 giây mới dừng hẳn; bấm lại lúc nòng còn quay thì tăng tiếp từ tốc độ đang có. Hai vạch bên tâm ngắm cho biết tốc độ. Giữ chuột phải ngắm thì nòng tự quay sẵn, chưa bắn và không sinh nhiệt; đủ tốc độ thì bấm chuột trái là bắn ngay.
- Bắn liền 40 viên thì quá nhiệt, minigun khoá 5 giây, rocket vẫn bắn được. Nhiệt từ 50 thì đạn đổi từ vàng sang đỏ. Các số nằm trong `dev/minigun.js`.
- Bốn chiêu, bảng điện tử giữa khoang cho biết còn bao lâu (nhìn từ ngoài thì là các ô ở góc phải dưới): C **Bộc Phá** (nổ hơi nén quanh robot trong 7 m: 50 sát thương ở gần, yếu dần ra rìa, hất địch văng ra, bớt 50 nhiệt, không gỡ được khoá quá nhiệt), Q **Thành Lũy** (5 giây, đỡ 250 sát thương từ phía trước), E **Đoạt Hồn** (kéo địch lại và làm chậm), X **Hỏa Vũ** (tám quả rơi thành hàng, để lại lửa). Các số nằm trong `dev/robotkit.js`.
- Kính cường lực ám màu nên nhìn ra hơi tối hơn ngoài trời. Mỗi viên trúng để lại một vết nhỏ; giáp xuống 80, 60, 40, 20 thì thêm một mảng nứt lớn ở chỗ vừa trúng, từ mức 20 kính thủng, hết giáp thì thủng to. Gần tâm ngắm vết nứt mờ đi để còn bắn được.
- Nhìn từ ngoài cũng thấy robot hỏng dần theo đúng các mức đó: 80 cháy sém và toé lửa, 60 thêm tia điện, đèn chập chờn và khói, 40 bắt lửa ở lưng, 20 cháy nhiều chỗ và khói đen, hết giáp thì cháy khắp thân, lửa lớn dần tới lúc nổ. Viên nào trúng thì toé lửa và để lại vết sém ở phía bị bắn.
- Màn hình giữa khoang nứt từ mức giáp 60, thêm một vết ở mỗi mức sau, và lâu lâu chập chờn: trung bình 6 giây một lần ở mức 60, 3 giây ở 40, 1,4 giây ở 20, 0,7 giây khi sắp nổ (`FAULT` trong `dev/robotkit.js`).
- Kính ngoài trong suốt, thấy phi công, ghế và hai cần (`cockpit()` trong `art/mech.py`, phi công trong `dev/robotseat.ts`). Kính nứt đúng chỗ như nhìn từ trong.
- Nhảy ra rồi thì cầm cờ lê, giữ chuột trái để đập: 120 sát thương mỗi phát (khoảng 80% máu người chơi, ai cũng gục ở phát thứ hai), mỗi 0,55 giây, với tới 2,4 m. Mèo cao 0,8 m, mắt ở 0,6 m, chạy nhanh hơn mức trung bình của người 15%, giữ Shift thì nhanh thêm như người. Chạy tới thì lao người, hai tay ném ra sau, chân cuốn khói. Tay góc nhìn thứ nhất là đôi tay chung, skin `meo`.
- Hitbox của mèo: `ZONES` trong `dev/cathit.js`, đủ các phần như người, gắn vào xương nên động tác nào cũng đi theo. Bật ô "Vùng trúng đạn" ở `/dev/?agent=meo`, hoặc ô "Hiện vùng trúng đạn" trong map test. Mèo có 100 máu; bỏ tick "Bot đứng yên" để bị bắn thử. Robot chưa có hitbox theo từng phần.
- Giáp dưới 35 thì khoang bốc khói, toé lửa, nháy đỏ. Còn 5% giáp trở xuống thì có tiếng bíp và chữ THOÁT NGAY, bấm F là nhảy ra được. Hết giáp thì 2 giây sau nổ; không bấm F thì lúc nổ mèo cũng tự văng ra. Vào trận và mỗi lần sống lại đều bắt đầu trong robot; nút "Thành mèo" để thử thẳng con mèo. Phải đập chết một địch bằng cờ lê thì mới bấm R gọi được robot mới; địch chết vì vụ nổ không tính. Robot rơi từ trên trời xuống đón mèo trong 0,9 giây; trong lúc đó mèo và robot không bị thương, địch ở dưới ăn tới 60 sát thương và bị hất ra. Vướng mái thì robot rơi ở chỗ trống gần nhất trong 2,5 m, không có thì báo. Số ở `CALL` trong `dev/robotkit.js`, tìm chỗ rơi là `dropSpot` trong `dev/robotmove.js`. Mèo gục thì R là chơi lại, trong robot mới. Hai mức này là `OUT` và `FUSE` trong `dev/robot.ts`.
- Thanh "Giáp", "Nhiệt" và hai nút "Giáp thấp", "Sắp nổ" để xem nhanh từng cảnh.

| File | Việc |
|---|---|
| `art/robot.py` | Dựng khoang lái: `blender -b --factory-startup -P art/robot.py`, ghi `robo_pit` và cờ lê `robo_wrench` vào `dev/guns_new/`. Hai tay nhìn từ trong là tay của robot bên ngoài (`art/mech.py`) |
| `art/mech.py` | Tách khớp và sơn lại robot nhìn từ ngoài: `blender -b --factory-startup -P art/mech.py -- <le_epic_mech.glb>`, ghi `mech_*` vào `dev/guns_new/` |
| `dev/robot.ts`, `dev/robot.html` | Trang thử: chuyển động, nhiệt, giáp, bảng số |
| `dev/robotbody.ts` | Robot nhìn từ ngoài: chân bám đất khi bước, thân xoay trên hông, tay súng |
| `dev/minigun.js` | Luật bắn của minigun: lấy đà, ngừng, quá nhiệt; test ở `test/minigun.test.js` |
| `dev/robotmove.js` | Số và luật nhảy, vượt tường, rơi; test ở `test/robotmove.test.js` |
| `dev/ledfonts.html` | Bảng mẫu font LED cho HUD robot (cần mạng); đang dùng mẫu 5, Tektur, cài trong gói `@fontsource/tektur` |
| `dev/robotkit.js` | Số và luật của bốn chiêu, cờ lê, các mức nứt kính; test ở `test/robotkit.test.js` |
| `dev/robotskills.ts` | Hình của bốn chiêu |
| `dev/robotglass.ts` | Kính cường lực: vết nứt, lỗ thủng, mảnh rơi |
| `dev/robotharm.ts` | Hư hỏng nhìn từ ngoài: chỗ vỡ (`PLAN`), tia lửa, tia điện, khói, lửa; độ dày theo từng mức là `HARM` trong `dev/robotkit.js` |
| `dev/pilot.ts` | Phi công sau khi nhảy ra, góc nhìn thứ nhất: tay và cờ lê |
| `dev/robotwalk.ts` | Mèo đi bộ nhìn từ ngoài: đi, chạy lủi, nhảy, phang cờ lê |
| `dev/cathit.js` | Hitbox của mèo; test ở `test/cathit.test.js` |
| `dev/puffs.ts` | Khói hoạt hình |
| `dev/robotseat.ts`, `dev/robotcat.ts` | Con mèo phi công ngồi trong khoang; hình ở `dev/cat/`, dựng bằng `art/cat.py` |
| `dev/dummies.ts` | Ba bia người |
| `dev/robotrange.js`, `dev/saverobot.mjs` | Khoảng kéo và số gốc của hai tay; kiểm tra và ghi `dev/robot.json` |
| `dev/motes.ts` | Đốm sáng và khói |

Phi công được dựng từ "Cat with jet pack" (https://sketchfab.com/3d-models/cat-with-jet-pack-9afc8fd58c0d4f7d827f2007d6ac1e80) của Muru, giấy phép CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/), theo tranh của Su Jian (https://www.artstation.com/artwork/Dxyyg9). Đã sửa: bỏ ba lô bay, đao, huy hiệu bát quái; cắt ngắn tai, nối dài tay; thêm ria, lông mày, bánh răng; sơn lại toàn bộ. Phải giữ dòng ghi tên này khi dùng. File gốc không nằm trong repo; tải bản GLB 4k ở trang trên rồi chạy `python art/cat.py <file.glb>`.

Robot nhìn từ ngoài là "Le Epic Mech" (https://sketchfab.com/3d-models/le-epic-mech-18feb3c805c44b98bfa62a9a00886ece) của Jungle Jim, giấy phép CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/), đã lật trái phải, tách khớp và sơn lại. Phải giữ dòng ghi tên này khi dùng. File gốc không nằm trong repo; tải bản GLB 4k ở trang trên nếu muốn dựng lại.

Trong console, `pose({ yaw, pitch, armour, heat, fire: 'l' | 'r' | 'lr', walk: 1 }, giây)` vẽ một khoảnh khắc, `play()` để chạy tiếp.
