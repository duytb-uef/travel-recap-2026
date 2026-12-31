# 2026 · Những nơi tôi đã đi

Website nhật ký hành trình của Trần Bảo Duy. HTML/CSS/JavaScript tĩnh, không cần backend hoặc API key.
Bản khởi đầu không chứa địa điểm giả hoặc dữ liệu cá nhân.

## Mở thử
Chạy `python -m http.server 8000` tại thư mục này, truy cập http://localhost:8000/.
Hoặc mở trực tiếp trang trên GitHub Pages sau khi bật Pages.

## Thêm địa điểm và ảnh
1. Mở `?edit=1` (nút Quản lý), điền tên, tỉnh/thành, ngày đi trong năm 2026, chủ đề và ghi chú.
2. Chọn tọa độ bằng cách chạm bản đồ hoặc nhập vĩ độ/kinh độ, có thể để trống.
3. Chọn tối đa 4 ảnh mỗi địa điểm. Ảnh được nén về JPEG và bỏ metadata gốc khi xử lý trong trình duyệt.
4. Lưu địa điểm. Bản nháp lưu trên trình duyệt (IndexedDB), không thay đổi nội dung công khai.
5. Xuất `trips.json`. Thay file này trong repo, commit & push. Khi Pages triển khai xong, khách truy cập sẽ thấy nội dung mới.
6. Có thể nhập lại JSON để khôi phục hoặc tiếp tục trên thiết bị khác. Nếu muốn nhập các ảnh lớn giữ nguyên chất lượng, đặt file ở thư mục `images/` và dùng đường dẫn ảnh trong JSON.

**Lưu ý về riêng tư:** GitHub Pages có thể công khai nội dung đã commit, bao gồm ảnh và tọa độ. Chỉ đưa lên những nơi và hình ảnh bạn muốn chia sẻ. Không đưa địa chỉ nhà, thông tin cá nhân nhạy cảm, token hoặc mật khẩu vào repository. Khi phóng gần địa cầu, trình duyệt tải phần đường phố đang xem từ OpenStreetMap.

## Triển khai trên GitHub Pages
Tạo repository riêng `duytb-uef/travel-recap-2026` (không ghi đè repository có sẵn).
Commit các tệp trong thư mục này lên nhánh `main`. Trên GitHub mở Settings > Pages > Build and deployment,
chọn Deploy from a branch > main > /(root), rồi Save.
Kiểm tra URL do GitHub cung cấp sau khi triển khai. URL dự kiến: https://duytb-uef.github.io/travel-recap-2026/.

Không cần GitHub token ở phía client. Các thao tác của khách truy cập không ghi trực tiếp vào repo.
Bản quyền nền bản đồ thuộc các cộng tác viên OpenStreetMap.

## Tạo video tổng kết dọc 9:16
- Mở mục **Video** sau khi đã nhập hành trình; ở chế độ Quản lý, video lấy từ bản nháp đang lưu trên trình duyệt.
- Chọn tiêu đề, phụ đề, nhịp chuyển cảnh, độ phân giải 720p hoặc 1080p và có/không hiện ảnh.
- Bấm Xem thử để xem hoạt ảnh; bấm Tạo video để ghi khung hình Canvas. Giữ trang mở tới khi hoàn tất.
- Chọn Lưu video. Trang ưu tiên MP4 nếu trình duyệt hỗ trợ ghi MP4, nếu không sẽ dùng WebM. Video không có âm thanh; có thể thêm nhạc mà bạn có quyền sử dụng sau khi lưu.
- Bấm **Xem thử mẫu** khi chưa có dữ liệu để xem địa cầu xoay. Các điểm mẫu chỉ dùng để minh họa và không được lưu vào nhật ký.
- Chọn ít nhất hai vị trí khác nhau trên bản đồ. Địa cầu nối các điểm có tọa độ bằng đường cong theo ngày đi. Tuyến đường chỉ mang tính minh họa. Những điểm chưa có tọa độ vẫn xuất hiện bằng tên, ngày và ảnh.
- Ảnh nền `earth.jpg` từ [NASA Earth Observatory, Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/), tháng 7 năm 2004, 5400 × 2700. Trình duyệt thiếu WebGL 2 hoặc không tải được ảnh sẽ dùng bản đồ vector Natural Earth từ [world-atlas](https://github.com/topojson/world-atlas).
- Máy bay đi theo đường cong minh họa. Khoảng cách ước tính theo cung tròn lớn giữa hai tọa độ, không phải số km di chuyển thực tế. Bạn có thể ẩn số km hoặc chọn màu đường bay.
- Tất cả tác vụ nhập và tạo video diễn ra trên thiết bị của bạn; ảnh và video không tự động tải lên server. Bản công khai GitHub Pages chỉ đọc `trips.json` đã commit.

Font dùng khi render video: Noto Sans và Noto Serif, bản phân phối theo SIL Open Font License 1.1; xem `fonts/LICENSE.txt`.
Khi nâng cấp từ phiên bản trước, giữ lại `trips.json` đã chứa địa điểm và thư mục ảnh của bạn.

## Phim trên địa cầu
Kéo để xoay địa cầu. Dùng + và − để phóng gần hoặc thu nhỏ, ◎ để về toàn cầu. Chi tiết phố được phóng đại trên mặt cầu để các điểm gần nhau dễ phân biệt. Mở trang chính để đặt ghim A, B bằng cách chạm bản đồ hoặc dán vĩ độ, kinh độ. Tên chỉ là nhãn. Bạn có thể kéo ghim, thêm điểm dừng, đảo chiều hay quay về điểm đầu. Dùng `?demo=1#studio` để thử với tuyến mẫu riêng biệt.

Các ghim được nối trực tiếp khi tự vẽ. Nút **Tìm đường** gửi tọa độ đến routing.openstreetmap.de (OSRM) theo chế độ ô tô, xe đạp hoặc đi bộ. Xe máy dùng tuyến tự vẽ. Bản đồ dùng các ô ảnh OpenStreetMap đang hiển thị. Thời gian và khoảng cách chỉ là ước tính.

Tuyến riêng lưu trong localStorage trên trình duyệt, tách biệt với trips.json. Tuyến mẫu không ghi đè tuyến riêng. Để bảo vệ vị trí nhà, hãy chọn giao lộ gần đó và kiểm tra phim trước khi chia sẻ. Phim dọc 720 × 1280, không âm thanh, xuất qua MediaRecorder khi trình duyệt hỗ trợ.
