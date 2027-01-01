# Squad Strike

Game bắn súng 3D nhiều người chơi trên trình duyệt: 10 nhân vật chia 5 vai, 6 bản đồ, 3 chế độ, có bot.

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
- **Đấu súng:** đấu đội chỉ bằng súng, không kỹ năng, chiêu cuối, nội tại, ngọc hay lựu đạn. Đội hạ đủ 40 địch trước thì thắng.

Trong phòng chờ, chủ phòng chỉnh được trận kết thúc khi nào: đủ 5 đến 100 mạng, hoặc hết 3 đến 30 phút, tuỳ cái nào tới trước. Các con số ở trên là mức ban đầu, thời gian ban đầu là 10 phút. Hết trận, mỗi người xem kết quả bao lâu tuỳ ý rồi bấm **Về phòng chờ**; chủ phòng bắt đầu trận mới thì ai còn xem cũng vào theo.

## Thung Lũng Rồng

Hai nhà ở hai góc, ba đường nối nhau; đường giữa chạy thẳng qua cầu vòm, sông chảy bên dưới, lội và chui qua gầm cầu được. Trời chạng vạng: đường đất vàng, rừng xanh, bóng tối tím. Hang Rồng và hang Baron sát mép nước (điểm A, B, chỗ mọc ngọc). Hang là hố tròn lộ thiên, quanh miệng là đất cao và một vòng tường cổ đổ nát: đứng sau tường bắn xuống qua khe, nhảy qua khe xuống hang, hoặc từ trong hang trèo hai cầu bậc vỡ lên khe.

- **Sảnh hồi sinh** là phế tích mở, nền màu của đội: hai cột La Mã còn đứng, một cột gãy, hai cột đổ. Chúng che hết đường ngắm từ ngoài nhà vào điểm hồi sinh. Địch bước vào mất 25 máu mỗi 0,4 giây.
- **Bụi cỏ** cao ngang ngực, đi xuyên qua được. Ngồi trong bụi thì bot cách hơn 4 m không thấy, đứng thì phải cách hơn 14 m.
- **Tảng đá lớn giữa cầu** che đường giữa, để hai nhà không bắn tỉa thẳng sang nhau.
- **Không đứng được trên đỉnh** vách đá, trụ, cột, cây và tảng đá cao. Đá thấp, thùng, lan can vẫn nhảy lên được.
- **Cây thông** chặn người và đạn, mọc thành cụm 2–3 cây sát vách.
- Bot rời nhà thì chọn một trong ba đường mà đi.

## Chiêu cuối

Thanh chiêu cuối tự đầy sau 2 phút còn sống. Hạ một địch được thêm 15%, đứng 2 giây cạnh viên ngọc vàng ở điểm A hoặc B được thêm 25%. Ngọc mọc lại sau 40 giây. Bảng điểm (Tab) cho biết ai đã có chiêu cuối.

## Phím

Phím kỹ năng xếp như Valorant. Đổi phím trong menu tạm dừng (Esc): bấm vào phím cần đổi rồi bấm phím mới, kể cả nút bên của chuột. Hai việc trùng phím thì tự đổi chỗ cho nhau. Mặc định:

| Phím | Việc |
| --- | --- |
| W A S D, chuột | Di chuyển, ngắm |
| Shift, Space | Chạy nhanh (lúc chạy nhanh không bắn được, thả Shift, ngắm hoặc trượt thì bắn được), nhảy; đang tiến sát vật thấp và mỏng (cao tới 1,5 m, dày tới 1,45 m) thì vượt qua; bắn lúc đó thì đạn bay theo hướng nòng súng |
| Ctrl hoặc Z | Ngồi, bấm lúc đang chạy nhanh thì trượt, vừa trượt vừa bắn được |
| Chuột trái, chuột phải | Bắn; giữ để ngắm, thả ra để thôi. Súng nào cũng ngắm được và vẫn ngắm trong lúc nạp đạn (trừ súng có ống ngắm, hạ xuống rồi tự đưa lên lại). Riêng súng chính của Strix và Falcon có ống ngắm phóng to |
| R, 1, 2, con lăn | Nạp đạn, đổi súng |
| C, Q, E | Ba kỹ năng, E là kỹ năng đặc trưng |
| X | Chiêu cuối, khi thanh nạp đầy |
| G | Lựu đạn |
| Chuột trái, chuột phải khi đang cầm kỹ năng hay lựu đạn | Dùng, cất đi. Với thứ ném hoặc đặt ra xa, game hiện đường bay và vòng rơi; bấm lại phím kỹ năng cũng cất đi |
| M | Mở, đóng bản đồ: tên khu vực, đồng đội, điểm A và B |
| P | Đổi giữa góc nhìn thứ nhất và thứ ba (sau vai), game nhớ cho lần sau. Đạn và kỹ năng đi tới chỗ tâm ngắm chỉ; dấu X đỏ là chỗ đạn bị vật gần chắn lại. Ngắm bằng ống ngắm thì tự vào góc nhìn thứ nhất. Khi xem đồng đội luôn là góc nhìn thứ ba |
| Caps Lock | Chuyển súng sang vai trái, vai phải (góc nhìn thứ nhất và thứ ba); mất nửa giây, lúc đó chưa bắn được |
| V | Kết liễu bằng dao: áp sát sau lưng địch, hoặc từ mọi phía khi địch đang choáng hay bị giữ chân. Hai người bị giữ tại chỗ tới khi xong; người ra đòn vẫn trúng đạn được. Thành công được 50 giáp trong 10 giây |
| Tab, Esc | Bảng điểm, tạm dừng (đổi đội cũng ở đây) |

Trong phòng, game chặn các phím tắt của trình duyệt như Ctrl + R (tải lại), Ctrl + S. Riêng Ctrl + W (đóng tab), Ctrl + T, Ctrl + N thì trình duyệt chỉ nhường khi chơi toàn màn hình trên Chrome hoặc Edge: tick **Tự vào toàn màn hình khi chơi** ở màn hình tạm dừng, hoặc dùng Z để ngồi.

Rơi cao thì mất máu: tới 3 m không sao, sau đó mỗi mét mất 12 (rơi 5 m mất 24, 8 m mất 60). Falcon không bị, và đang được Phi trảo kéo hay đang lướt Ám bộ thì cú rơi tính lại từ đầu. Số ở `FALL` trong `shared/config.js`, luật ở `server/fall.js`.

Bắn theo tâm ngắm giữa màn hình: đứng yên thì viên đầu đi đúng tâm, di chuyển hoặc nhảy thì đạn tản rộng, ngồi hoặc ngắm thì súng ít giật và chụm hơn. Không ngắm thì tản gấp 2,5 và giật gấp 2 so với số của súng (`HIP` trong `shared/config.js`; súng có ống ngắm và súng hoa cải chỉ tăng giật). Không ngắm thì súng leo dọc đều tới viên cuối; kéo chuột xuống ghìm tâm thì giật dọc giảm, giật ngang tăng (`Grip` trong `src/weapons/gunplay.ts`). Đang chạy thì giật mạnh thêm, ngồi thì giật nhẹ và chụm hơn, kể cả lúc ngắm; riêng ngồi ngắm chỉ hơn đứng ngắm một chút. Mỗi súng có số riêng cho các phần này: `free`, `held`, `jolt`, `low`. Bốn vạch tâm nở ra đúng bằng vùng đạn có thể rơi. Bắn trúng thì hiện dấu X và số sát thương (vàng là trúng đầu, đỏ là hạ gục), nhưng game không cho biết địch còn bao nhiêu máu. Khi bị hạ, camera theo một đồng đội còn sống, chuột trái để đổi người. Số liệu từng súng ở `shared/config.js`, công thức ở `src/weapons/gunplay.ts`.

## Phát triển

    npm run dev              # giao diện ở 5173, server riêng ở 8090 (đổi bằng GAME_PORT), tự cập nhật khi sửa mã
    npm test                 # luật chơi, kỹ năng, sát thương theo bộ phận, đường đi trên bản đồ, lệnh debug
    npm run build:artifact   # tạo dist-artifact/: index.html, props.json cùng agents/, guns/, maps/, sfx/, tex/

Artifact cần khả năng `room` và `ui`. Tải lên cả thư mục `dist-artifact/` và giữ nguyên đường dẫn.

### Công cụ dev

Chạy `npm run dev` rồi mở `http://localhost:5173/dev/` để xem nhân vật và chỉnh dáng, hoặc `http://localhost:5173/?try=loi` để vào phòng tập có bảng debug. Hướng dẫn đầy đủ: [dev/README.md](dev/README.md).

Chỉ `npm run dev` có các công cụ này. Khi đang chạy dev, ai cùng mạng LAN mở trang cũng dùng được lệnh debug.

### Mã nguồn

- `shared/config.js`: chỉ số súng, nhân vật, kỹ năng, luật thắng. `shared/hitbox.json`: vùng trúng đạn trên người, chỉnh ở `/dev/`; `shared/hit.js` tính viên đạn trúng chỗ nào.
- `shared/maps.js`: danh sách bản đồ. Mỗi file trong `shared/maps/` là mặt bằng của một bản đồ, chỉ có dữ liệu: `dunes.js` (Đồi Cát), `toscana.js` (Toscana), `medina.js` (Phố Xanh), `lagoon.js` (Thành Phố Nổi), `cloister.js` (Tu Viện Mây), `rift.js` (Thung Lũng Rồng). `town.js` biến mặt bằng thành bản đồ, `carve.js` khoét đường và phòng ra khỏi khối nhà; `terrain.js` làm việc đó cho map ngoài trời có vách và dốc chạy chéo. `shared/map.js`: va chạm và tia ngắm; `shared/aim.js`: chỗ rơi của đồ ném và đồ đặt. Cả hai dùng chung cho server và client, nên chỗ ngắm thấy là chỗ rơi thật.
- `server/hub.js`: phòng và người chơi, dùng chung cho LAN, artifact và Cloudflare. `server/room.js`: luật trận. `server/skills.js`: dùng kỹ năng; `server/field.js`: vật kỹ năng để lại trên sân (ụ súng, đĩa xung, vùng lửa…); `server/charge.js`: thanh chiêu cuối và ngọc năng lượng; `server/ultimate.js`: phần chạy tiếp của chiêu cuối sau khi bấm; `server/drone.js`: lái cú máy; `server/hawk.js`: chim ưng của Falcon; `server/mend.js`: truyền máu; `server/status.js`: trạng thái gây lên người (chậm, cháy, trói…); `server/fountain.js`: sảnh hồi sinh đốt địch; `server/combo.js`: cách các kỹ năng của một nhân vật nối với nhau; `server/space.js`: phép đo vị trí. `server/bots.js`: bot. `server/debug.js`: lệnh của bảng debug, chỉ chạy với `npm run dev`.
- `server/execute.js`: luật kết liễu bằng dao (phím V). `shared/execute.js` có tầm, góc, phần thưởng (`EXECUTE`); thời gian từng đoạn ở `shared/execute.json`, chỉnh ở `/dev/`. `src/match/takedown.ts` cho hai nhân vật diễn trong trận.
- `worker/index.js`: server khi chạy trên Cloudflare, bọc `Hub` trong một Durable Object.
- `src/`: phần chạy trong trình duyệt, chia theo chức năng:
  - `core/`: kiểu dữ liệu, lưu cài đặt, phím bấm (`keys.ts`), tải file. `net/`: WebSocket và đường truyền qua artifact (`live.ts`).
  - `match/`: điều khiển và vòng lặp trận, lái cú (`drone.ts`). `ui/`: sảnh, HUD, icon, demo kỹ năng. `styles/`: CSS của từng phần.
  - `characters/`: tải nhân vật, xương, vật liệu, chuyển động; `looks.ts` là màu, cách phối mảng và độ thon của từng người, `physique.ts` nắn dáng khi tải, `fall.ts` là cách ngã, `ownbody.ts` và `trunk.ts` là thân mình thấy khi nhìn xuống, `sleeves.ts` là đôi tay góc nhìn thứ nhất dùng chung cho mọi người (mỗi người một ảnh `public/agents/<mã>_arm.webp`). `weapons/`: mẫu súng, tay và súng góc nhìn thứ nhất, vỏ đạn, dao phóng (`blades.ts`); `finishes.ts` là màu sơn, `handling.ts` là cách từng khẩu loé lửa, `reload.ts` là động tác thay đạn. Số đo các dáng ở `src/pose.json`, `src/stands.json`, `src/skins.json`, chỉnh ở `/dev/`.
  - `world/`: bản đồ, đồ vật rời (`props.ts`), ánh sáng, sân khấu ở sảnh. `effects/`: `casts.ts` là hiệu ứng lúc dùng từng kỹ năng, ghép từ hoạ tiết (`marks.ts`), mảnh bay (`pieces.ts`) và khối mọc từ đất (`growths.ts`). Đồ đặt ra sân: `models.ts` là hình, `living.ts` là chuyển động, `things.ts` quản lý. `fx.ts`: hạt, đạn, đèn; `zones.ts`: vùng trên mặt đất; `aiming.ts`: đường bay và vòng rơi khi giữ phím; `beams.ts`: luồng sét của Volt; `ribbon.ts`: dải băng cả hai cùng dùng; `waves.ts`: sóng xuyên tường (Dạ triều, Chấn hồn); `sweeps.ts`: sóng âm chạy trên mặt đất và tường (vẽ trong `world/mapshader.ts`); `sound.ts`: cột âm thanh, mặt trống, đá vỡ của Tempo. `render/`: các bước dựng hình, mức chất lượng, đoạn shader dùng chung (`surface.ts`), nạp trước lên card đồ hoạ (`preload.ts`).
  - `audio/`: âm thanh 3D. `engine.ts` lo hướng, khoảng cách, tường chặn và tiếng vang của từng bản đồ; `samples.ts` tải bản thu; `surface.ts` tìm mặt sàn dưới chân cho tiếng bước. Nghe thử ở `/dev/sound.html` khi chạy `npm run dev`.
- `dev/`: công cụ dev, và trang xem riêng từng khẩu súng, bản đồ khi chỉnh hình. `faces.html` dựng lại chân dung ở sảnh; đổi `looks.ts` thì mở trang này, lưu ảnh vào `public/agents`.
- `art/`: script Blender dựng hình. `paint.py` tự vẽ vật liệu bản đồ, `stylise.py` chuyển ảnh quét thành nét tranh tay, `town.py`, `cover.py`, `landmarks.py` dựng nhà cửa, chỗ nấp và công trình cao, `maps.py` nướng ánh sáng bản đồ, `agents.py` và các file `agent*.py` dựng nhân vật, `guns.py` dựng súng, `sounds.sh` tải và cắt tiếng (cần ffmpeg có libopus và bsdtar). Kết quả nằm trong `public/`.

Map dựng bằng khối (`blocks: true`, hiện có `toscana_blocks`): mỗi mặt là một hình chữ nhật phẳng, cửa sổ, cửa và viền đá là ảnh in lên. `art/atlas.py` in các mẫu chi tiết thành `public/tex/facade_*` và `steps_*`, `art/blocks.py` dựng khối. `slopes: true` cho người chơi đi cầu thang như đi dốc trơn, dù nhìn vẫn là bậc. Dựng lại:

```
node art/dump.mjs <thư mục tạm>
blender -b --factory-startup -P art/atlas.py
blender -b --factory-startup -P art/maps.py -- <thư mục tạm> toscana_blocks
```

Map ngoài trời (`shared/maps/terrain.js`, hiện có `rift`) cũng dựng như vậy, chỉ khác là vách và dốc chạy chéo 45 độ được: mặt bằng chỉ gồm các ô thẳng và dải chéo, cây và đá là vật rời. Nướng bằng `art/maps.py` như trên với tên `rift`. Cách làm một map mới từng bước: [.claude/skills/lam-map/SKILL.md](.claude/skills/lam-map/SKILL.md).

Đồ vật rời (thùng, xe hoa quả, ban công, đài phun nước...) không dính vào map và dùng lại được ở mọi map:

- `shared/props.json`: tên, kích thước và vật nào chặn người, chặn đạn. `art/props.py` dựng hình (chạy bằng Python có numpy, không cần Blender), ghi ra `public/props.json` và `shared/shapes.json` (hình thật để tính đạn và tầm nhìn).
- Đặt vật vào map: thêm vào `objects` của map một dòng `{ "id": "cart", "p": [x, y, z], "turn": 90, "s": [1, 1, 1], "c": "#c8573a" }`. `p` là giữa chân vật, tính bằng mét từ giữa map; `turn` là độ xoay, `s` là tỉ lệ, `c` là màu sơn; ba số sau bỏ trống cũng được. Vật treo tường có lưng quay về tường.
- Danh sách của Toscana khối: `shared/maps/toscana_blocks.objects.json`. Thêm, bớt, dời vật không cần nướng lại ánh sáng. `art/objects.py` tạo danh sách này lần đầu từ map gốc; chạy lại sẽ ghi đè những chỗ đã sửa tay.
- Cửa sổ và cửa chính được chia thành các cột đều nhau trong `spots()` của `art/blocks.py`. Sửa cách chia thì nướng lại map, rồi chạy `python art/objects.py <thư mục tạm> toscana toscana_blocks walls` để ban công, mái hiên và đèn theo kịp; các vật khác giữ nguyên.

Sửa khối va chạm trong `shared/maps.js` hay `shared/maps/` thì phải chạy lại `art/maps.py` cho bản đồ đó, nếu không hình và va chạm sẽ lệch nhau.

## Nguồn

Bản đồ: mặt bằng tự thiết kế. Vật liệu: tự vẽ bằng `art/paint.py`, phần còn lại từ Poly Haven (CC0), vẽ lại bằng `art/stylise.py`. Cơ thể gốc: Human Base Meshes của Blender Studio (CC0). Font: Big Shoulders Display, Be Vietnam Pro (OFL).

Súng đang thử `smg2` (LS-20), chưa có trong game: "Cyberpunk light auto gun" (https://sketchfab.com/3d-models/cyberpunk-light-auto-gun-4a87c7587a824786a7e8eda2036e0665) của Léonard_Doye (Leoskateman), CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/), đã sửa dáng và sơn lại.

Súng đang thử `ar3` (LA-15), chưa có trong game: "Sci-Fi AK Rifle gameready (Free)" (https://sketchfab.com/3d-models/sci-fi-ak-rifle-gameready-free-2d0d3410970d49c6865d00be15048f72) của Egor Likhachev, dựng theo bản vẽ của Eldar Safin (https://www.artstation.com/ravenor), CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/), đã sửa dáng và sơn lại.

Âm thanh, tất cả là bản thu thật:

- Tiếng súng: The Free Firearm Sound Library của Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney (CC0, opengameart.org).
- Bước chân: giày boot thu trên từng loại nền, từ freesound.org, đều CC0. sturmankin: bê tông, gạch men, sàn gỗ, thảm. Nox_Sound: đá, sỏi, cỏ, kể cả tiếng nhảy và tiếp đất. BlondPanda: sàn thép rỗng của một thang máy cũ, dùng cho container và xe. SoftDistortionFX: lưới sắt. florianreichelt: gỗ rỗng, dùng cho thùng gỗ. NachtmahrTV: lội vũng nước.
