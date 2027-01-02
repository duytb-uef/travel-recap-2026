# 2026 · Những nơi tôi đã đi

Website nhật ký hành trình của Trần Bảo Duy. HTML/CSS/JavaScript tĩnh, không cần backend hoặc API key.
Bản khởi đầu không chứa địa điểm giả hoặc dữ liệu cá nhân.

## Mở thử
Chạy `python -m http.server 8000` tại thư mục này, truy cập http://localhost:8000/.
Hoặc mở trực tiếp trang trên GitHub Pages sau khi bật Pages.

## Địa chỉ hành chính Việt Nam
Web dùng danh mục hai cấp gồm 34 tỉnh, thành và 3.321 xã, phường, đặc khu. Nhập **Phường Gia Định, TP.HCM** để tìm ngay trên máy. Có thể gõ không dấu. Khi có nhiều kết quả cùng tên, thêm tỉnh, thành để phân biệt. Ghim đại diện nằm trong địa giới của đơn vị, không nhất thiết ở trụ sở hành chính.

Khi mở nhật ký, nhập JSON hoặc chọn ghim, web đối chiếu tọa độ với ranh giới để hiển thị địa chỉ hiện hành và thống kê theo tỉnh, thành mới. Tên địa điểm và tọa độ được giữ nguyên. Ranh giới đã được giản lược nên ghim sát ranh hoặc ngoài khơi có thể thiếu hoặc sai địa chỉ. Khi không xác định được xã, phường, web chỉ đối chiếu tên tỉnh cũ nếu có. Vị trí đường phố và cơ sở cụ thể vẫn phụ thuộc dịch vụ bản đồ.

Danh mục lấy từ [Province Open API v2](https://provinces.open-api.vn/api/v2/?depth=2), ranh giới từ [GeoVN](https://github.com/truongdinh018/GeoVN) dựa trên [Vietnamese Provinces Database](https://github.com/thanglequoc/vietnamese-provinces-database) theo [giấy phép MIT](vn-license.txt). Tham chiếu [danh mục hành chính của Chính phủ](https://xaydungchinhsach.chinhphu.vn/bang-danh-muc-va-ma-so-cua-34-tinh-thanh-moi-cac-don-vi-hanh-chinh-cap-xa-moi-11925070418263625.htm).

Để cập nhật dữ liệu tĩnh, tải [danh mục](https://provinces.open-api.vn/api/v2/?depth=2) và [ranh giới](https://raw.githubusercontent.com/truongdinh018/GeoVN/main/data/wards.geojson) rồi chạy `node build-vn.cjs vn-source.json vn-geometry.json`. Kiểm tra các thay đổi mã, tên và ranh giới trước khi phát hành lại `vn-data.js`.

## Dán địa điểm
Dán mỗi điểm một dòng hoặc nhập như **Hà Nội → Đà Nẵng → Hội An** rồi bấm **Tạo hành trình**. Web tra từng tên qua Photon và Open-Meteo. Kiểm tra những điểm trùng tên trước khi thêm. Mặc định, điểm đầu tiên của hành trình là nơi quay về sau mỗi điểm đến. Ví dụ A → B → C thành A → B → A → C → A. Bỏ chọn **Quay lại điểm xuất phát sau mỗi điểm đến** để nối thẳng theo thứ tự nhập. Lượt về tự động chỉ hiện trên tuyến và video. Có thể hoàn tác lần thêm vừa rồi.

## Tốc độ video
Chọn tốc độ từ 1× đến 3× trước hoặc trong khi xem thử. Phim xuất ra dùng tốc độ vừa chọn, mặc định 1,5×. Âm thanh giữ tốc độ gốc. Nhạc ngắn tự lặp qua mọi lượt đi, lượt về và nhỏ dần ở cuối cảnh tổng kết. Khi nối vòng, web bỏ phần im lặng cuối tệp dài từ 0,25 giây và giữ các khoảng nghỉ giữa bài. Giữ trang mở trong suốt quá trình xuất phim.

## Địa điểm chỉ có tên
Chọn **Chỉ dùng tên** để tạo clip mà không tra cứu địa danh. Theo mặc định, web vẫn tìm vị trí và giữ tên đã nhập nếu chưa có kết quả rõ ràng. Chặng thiếu vị trí sẽ được minh họa trong video và không cộng vào số km.

## Số lần đi
Mỗi điểm đến mặc định đi một lần. Nhập số từ 1 đến 999 trong ô **Số lần đi**, hoặc dán **Hà Nội → Đà Nẵng x3 → Huế**. Có thể sửa bằng cách bấm vào tên điểm trên tuyến. Khi tắt tự về, các lượt lặp xuất phát từ điểm liền trước. Mỗi địa điểm chỉ lưu một mục cho các lượt lặp đó.

## Thêm địa điểm và ảnh
1. Gõ tên, địa chỉ hoặc dán đường dẫn đầy đủ có ghim từ Google Maps, bấm **Tìm**, kiểm tra địa chỉ rồi chọn kết quả. Tọa độ được điền tự động. Có thể chạm địa cầu để tự ghim.
2. Các điểm được nối theo thứ tự thêm trên quả cầu và trong video.
3. Chọn tối đa 4 ảnh mỗi địa điểm. Ảnh được nén về JPEG và bỏ metadata gốc khi xử lý trong trình duyệt.
4. Bấm **Thêm vào hành trình** cho mỗi điểm. Bản nháp lưu trên trình duyệt (IndexedDB), không thay đổi nội dung công khai.
5. Xuất `trips.json`. Thay file này trong repo, commit & push. Khi Pages triển khai xong, khách truy cập sẽ thấy nội dung mới.
6. Có thể nhập lại JSON để khôi phục hoặc tiếp tục trên thiết bị khác. Nếu muốn nhập các ảnh lớn giữ nguyên chất lượng, đặt file ở thư mục `images/` và dùng đường dẫn ảnh trong JSON.

**Lưu ý về riêng tư:** GitHub Pages có thể công khai nội dung đã commit, bao gồm ảnh và tọa độ. Chỉ đưa lên những nơi và hình ảnh bạn muốn chia sẻ. Không đưa địa chỉ nhà, thông tin cá nhân nhạy cảm, token hoặc mật khẩu vào repository. Recap gửi tên địa điểm đến Photon và Open-Meteo khi tìm kiếm, thử lại các tên chưa có kết quả và tự tra điểm thiếu tọa độ khi mở bản nháp. Điểm chủ động lưu chỉ tên được bỏ qua. Với bản nháp cũ ghi “Chỉ tên”, dùng nút tìm cả nhóm nếu muốn tra cứu. Ghim trực tiếp không cần dịch vụ tìm tên.

## Triển khai trên GitHub Pages
Tạo repository riêng `duytb-uef/travel-recap-2026` (không ghi đè repository có sẵn).
Commit các tệp trong thư mục này lên nhánh `main`. Trên GitHub mở Settings > Pages > Build and deployment,
chọn Deploy from a branch > main > /(root), rồi Save.
Kiểm tra URL do GitHub cung cấp sau khi triển khai. URL dự kiến: https://duytb-uef.github.io/travel-recap-2026/.

Không cần GitHub token ở phía client. Các thao tác của khách truy cập không ghi trực tiếp vào repo.
Tra địa danh qua [Photon](https://photon.komoot.io/) với dữ liệu © OpenStreetMap contributors và Open-Meteo Geocoding API với dữ liệu GeoNames. Mỗi kết quả có liên kết đến bản đồ. Dữ liệu trực tuyến có thể thiếu địa điểm hoặc địa chỉ mới. Phạm vi Tự động ưu tiên Việt Nam cho từ viết tắt và quận đánh số. Chọn Toàn thế giới để bỏ ưu tiên này. Link có ghim được phân tích cục bộ, link rút gọn không được gửi tới dịch vụ tra cứu.

## Tạo video tổng kết dọc 9:16
- Địa cầu và video dùng chung danh sách địa điểm. Trang chính đọc bản nháp trên trình duyệt. Mở ?public=1 để chỉ xem dữ liệu công khai.
- Chọn tiêu đề, phụ đề, nhịp chuyển cảnh, độ phân giải 1080p (mặc định, 14 Mbps) hoặc 720p (6 Mbps, tệp nhẹ hơn) và có/không hiện ảnh.
- Bấm Xem thử để xem hoạt ảnh; bấm Tạo video để ghi khung hình Canvas. Giữ trang mở tới khi hoàn tất.
- Chọn Lưu video. Trang ưu tiên MP4 nếu trình duyệt hỗ trợ ghi MP4, nếu không sẽ dùng WebM. Mở **Âm thanh cho video** để chọn tệp âm thanh hoặc video trên máy. Âm thanh sẽ phát khi xem thử và được ghép vào phim khi xuất. Tệp chỉ dùng trong phiên hiện tại.
- Bấm **Xem thử mẫu** khi chưa có dữ liệu để xem địa cầu xoay. Các điểm mẫu chỉ dùng để minh họa và không được lưu vào nhật ký.
- Chọn ít nhất hai vị trí khác nhau trên bản đồ. Địa cầu nối các điểm có tọa độ bằng đường cong theo thứ tự thêm. Tuyến đường chỉ mang tính minh họa. Những điểm chưa có tọa độ vẫn xuất hiện bằng tên và ảnh.
- Ảnh nền `earth.jpg` từ [NASA Earth Observatory, Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/), tháng 7 năm 2004, 5400 × 2700. Trình duyệt thiếu WebGL 2 hoặc không tải được ảnh sẽ dùng bản đồ vector Natural Earth từ [world-atlas](https://github.com/topojson/world-atlas).
- Máy bay đi theo đường cong minh họa. Khoảng cách ước tính theo cung tròn lớn giữa hai tọa độ, không phải số km di chuyển thực tế. Bạn có thể ẩn số km hoặc chọn màu đường bay.
- Tất cả tác vụ nhập và tạo video diễn ra trên thiết bị của bạn; ảnh và video không tự động tải lên server. Bản công khai GitHub Pages chỉ đọc `trips.json` đã commit.

Font dùng khi render video: Noto Sans và Noto Serif, bản phân phối theo SIL Open Font License 1.1; xem `fonts/LICENSE.txt`.
Khi nâng cấp từ phiên bản trước, giữ lại `trips.json` đã chứa địa điểm và thư mục ảnh của bạn.

## Hiệu ứng camera và dữ liệu bản đồ
- Xem thử, kéo thanh thời gian và xuất ngay từ cửa sổ phát. Phim mẫu dùng năm điểm công cộng, không lưu vào nhật ký.
- Khi bật ảnh chi tiết, trình duyệt tải một số khung ảnh vệ tinh theo vùng từ [EOxCloudless của EOX](https://cloudless.eox.at/), dữ liệu Copernicus Sentinel 2016 đã chỉnh sửa, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ảnh được cắt, phóng và phối với nền NASA. Có thể tắt tính năng này khi cần giữ riêng tư vùng đi.
- Video hiển thị cờ Việt Nam cạnh tên điểm đến có mã VN. Với ghim chưa có mã quốc gia, ứng dụng đối chiếu tọa độ trên máy với `vietnam.json` trích từ [Natural Earth Admin 0, 1:10m](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/). Một số đảo được nhận diện thêm theo tên. Ghim sát biên giới, bờ biển hoặc đảo nhỏ có thể nhận diện chưa chính xác.
- Recap hiển thị cờ Việt Nam cho Hoàng Sa và Trường Sa. Khi nhập tên cả quần đảo, ứng dụng lấy [đảo Hoàng Sa](https://cttdt.danangportal.gov.vn/vi/w/ubnd-huyen-hoang-sa-i) và [đảo Trường Sa Lớn](https://vpubnd.daklak.gov.vn/CMS/Content/VanBan/2026/01-2026/Trung%20uong/61.2025.TT-BXD.pdf#page=3) làm ghim đại diện để minh họa và ước tính khoảng cách. Ghim đại diện không xác định ranh giới vùng biển. Muốn chọn điểm cụ thể, hãy dùng liên kết có tọa độ.
- Video chọn phương tiện theo khoảng cách đường chim bay của từng chặng. Dưới 20 km luôn đi ô tô. Từ 20 đến 90 km mặc định đi ô tô, trên 90 km mặc định đi máy bay. Có thể đổi riêng hai nhóm này trong phần Dựng phim.
- Khi bật bám đường, routing.openstreetmap.de nhận tọa độ các chặng ô tô để tính đường bằng OSRM, dữ liệu © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Khi có kết quả, video dùng số km đường bộ và giữ nguyên phương tiện. Nếu tắt hoặc không tìm được đường, xe vẫn xuất hiện trên tuyến minh họa tính theo đường chim bay.
- Tổng km là tổng các quãng đường ước tính theo loại chặng. Tổng kết đếm số chặng giữa những điểm có tọa độ khác nhau. Phim mẫu bật cả ảnh chi tiết và định tuyến.
