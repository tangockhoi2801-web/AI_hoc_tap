# QUESTIFY — Learning Universe

MVP nền tảng học tập thích ứng kết hợp gamification cho học sinh THPT, gồm Toán, Vật lý và Hóa học.

## Website

https://tangockhoi2801-web.github.io/AI_hoc_tap/

## Chạy local

```bash
python -m http.server 8000
```

Mở http://localhost:8000.

## Công nghệ và giới hạn

Ứng dụng chạy phía trình duyệt, lưu dữ liệu bằng localStorage. Adaptive engine và AI Tutor hiện là chế độ rule-based demo, chưa kết nối mô hình AI tạo sinh hay backend. Dữ liệu câu hỏi là nội dung mẫu cần giáo viên bộ môn rà soát trước khi dùng chính thức.

Source đầy đủ sẽ được bung vào repository bởi GitHub Actions từ gói `.source-archive` khi workflow deploy chạy lần đầu.