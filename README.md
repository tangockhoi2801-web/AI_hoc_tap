# QUESTIFY — Learning Universe

MVP website học tập thích ứng kết hợp gamification cho học sinh THPT. Bản MVP tập trung vào ba môn Toán, Vật lý và Hóa học; hiện chạy hoàn toàn ở phía trình duyệt và lưu dữ liệu trong `localStorage`.

## Truy cập demo

- Khi deploy bằng GitHub Pages: `https://tangockhoi2801-web.github.io/AI_hoc_tap/` (đường dẫn dự kiến theo tên repository; chỉ hoạt động sau khi GitHub Pages được bật và workflow deploy thành công).
- Chạy local: cần Node.js hoặc Python có sẵn. Từ thư mục dự án:

```bash
python -m http.server 8000
```

Mở `http://localhost:8000` trong trình duyệt. Không mở trực tiếp `index.html` bằng `file://`, vì trình duyệt có thể chặn ES modules.

## Cấu trúc

```text
.
├── index.html
├── styles.css
├── favicon.svg
├── src/
│   ├── data.js       # Môn học, kỹ năng, câu hỏi, huy hiệu
│   ├── store.js      # Lưu/đọc localStorage, import/export
│   ├── engine.js     # Mastery, adaptive recommendation, XP, review schedule
│   └── app.js        # Giao diện và luồng tương tác
└── .github/workflows/pages.yml
```

## Tính năng hoạt động trong MVP

- Dashboard, ba Learning Worlds, bản đồ kỹ năng có quan hệ tiên quyết.
- 15 kỹ năng mẫu (5 kỹ năng/môn) và 45 câu hỏi trắc nghiệm (3 câu/kỹ năng), có đáp án, lời giải, gợi ý nhiều mức và nhóm lỗi tiềm năng.
- Phiên luyện tập, đánh giá đầu vào ngắn, Boss Battle và trang tổng kết.
- Hồ sơ năng lực rule-based: độ chính xác có làm trơn khi mẫu nhỏ, có xét độ khó, số câu hỏi khác nhau, độ tin cậy và lịch ôn.
- Nhiệm vụ hằng ngày được chọn từ kỹ năng cần ưu tiên; XP cộng một lần cho câu hỏi đúng đầu tiên và phần thưởng nhiệm vụ.
- Huy hiệu, level, streak không mang tính phạt.
- Error Notebook, ghi chú cá nhân, đánh dấu đã ôn và làm lại câu hỏi.
- Learning Analytics: nhịp học 14 ngày, nhóm lỗi, tiến trình theo môn và kỹ năng ưu tiên.
- Gia sư demo rule-based với thư viện giải thích mẫu; không giả lập kết nối AI.
- Lưu dữ liệu cục bộ; xuất/nhập JSON; chỉnh hồ sơ; xóa dữ liệu.
- Responsive desktop/tablet/mobile.

## Giới hạn cần biết

1. **Không có backend hoặc tài khoản thật.** Dữ liệu nằm trong trình duyệt và không tự đồng bộ giữa thiết bị.
2. **Chưa có mô hình AI tạo sinh.** Gợi ý nhiệm vụ là thuật toán rule-based; Tutor chỉ truy xuất mẫu giải thích cục bộ.
3. **Chưa triển khai BKT/IRT hoặc mô hình trí nhớ đã hiệu chuẩn.** Mastery, confidence và lịch ôn là ước lượng heuristic dành cho MVP, không phải phép đo tâm lý/giáo dục đã được kiểm định.
4. **Nội dung là bộ câu hỏi mẫu biên soạn nội bộ.** Các câu hỏi cần được giáo viên bộ môn rà soát trước khi dùng chính thức; chưa tuyên bố tương thích đầy đủ với mọi bộ sách giáo khoa hoặc phân phối chương trình.
5. Câu hỏi hiện hỗ trợ trắc nghiệm một đáp án. Đúng/Sai, trả lời ngắn, nhập công thức, câu hỏi nhiều bước, công cụ tạo phương trình và LaTeX renderer chưa có trong bản này.
6. Bài đánh giá đầu vào là bài sàng lọc ngắn và không đủ cơ sở để kết luận tuyệt đối về năng lực.
7. Chưa có giao diện quản trị nội dung, xác thực, phân quyền giáo viên, đồng ý của phụ huynh, chính sách lưu trữ server hoặc quy trình xóa dữ liệu từ xa.

## Cá nhân hóa MVP

- Câu trả lời được lưu thành learning attempt cùng kỹ năng, độ khó, thời lượng và nhóm lỗi tiềm năng.
- Mastery score sử dụng kết quả gần đây có trọng số theo độ khó và một prior yếu để tránh kết luận cực đoan khi mẫu nhỏ.
- Trọng số đáp án đúng có giảm khi người học dùng gợi ý; số lần dùng gợi ý cũng làm giảm confidence. Một kỹ năng chỉ được đánh dấu thành thạo khi có ít nhất 5 lượt gần đây, tối thiểu 3 câu hỏi khác nhau, ít nhất 2 mức độ khó, ít nhất 3 lượt đúng không dùng gợi ý và mastery từ 85% trở lên.
- Kỹ năng phụ thuộc chỉ mở khi các kỹ năng tiên quyết đạt trạng thái thành thạo hoặc đã có dữ liệu luyện tập đủ điều kiện.
- Nhiệm vụ ưu tiên kỹ năng yếu, lỗi lặp lại và nội dung đã đến hạn ôn.
- XP và level được lưu tách biệt khỏi mastery.

## Kiểm thử nhanh

1. Mở website, vào một môn và mở kỹ năng đầu tiên.
2. Chọn đáp án sai, kiểm tra phần giải thích; mở Error Notebook để thấy câu hỏi vừa sai.
3. Làm lại câu hỏi và trả lời đúng; kiểm tra XP sửa lỗi chỉ được cộng một lần.
4. Làm đủ 3 lượt của Daily Quest; kiểm tra nhiệm vụ hoàn thành và XP cộng một lần.
5. Tải lại trang; kiểm tra lịch sử và XP vẫn còn.
6. Vào Cài đặt hồ sơ, xuất JSON; thử nhập lại file đã xuất.
7. Đánh giá đầu vào từng môn; mở Analytics để xem hoạt động và hồ sơ cập nhật.

## Deploy GitHub Pages

Repository có workflow `.github/workflows/pages.yml`. Trong GitHub, vào **Settings → Pages**, chọn **GitHub Actions** làm Build and deployment source. Sau đó workflow sẽ xuất bản nội dung ở nhánh `main` khi có commit mới. URL dự kiến: `https://tangockhoi2801-web.github.io/AI_hoc_tap/`.

## Định hướng nâng cấp

- Backend API + PostgreSQL, tài khoản học sinh và đồng bộ đa thiết bị.
- CMS cho giáo viên kiểm duyệt, gắn nguồn và phiên bản câu hỏi.
- BKT/IRT hoặc mô hình knowledge tracing được kiểm định trên dữ liệu phù hợp.
- Retrieval-augmented AI Tutor với nguồn kiến thức được duyệt, gọi API ở server-side và không để lộ khóa bí mật ở frontend.
- Câu hỏi nhiều định dạng, KaTeX/MathJax, trình nhập công thức và đánh giá câu trả lời tự luận.
- Consent, privacy-by-design, quy trình lưu/xóa dữ liệu và bảo vệ người học chưa thành niên.
