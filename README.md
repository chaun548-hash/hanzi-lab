# HANZI LAB — 汉字学习空间

Ứng dụng web một tệp (`index.html`) để học chữ Hán theo giáo trình **HSK 1–2** (HSK标准教程), giải thích bằng tiếng Việt, chữ giản thể và Pinyin có dấu thanh.

**Mở trực tuyến:** https://chaun548-hash.github.io/hanzi-lab/ (sau khi bật GitHub Pages)
**Mở ngoại tuyến:** tải `index.html` rồi mở bằng trình duyệt; không cần cài đặt.

## Tính năng
- Lộ trình theo bài, kho từ vựng 353 từ, hồ sơ từng từ với 5 tầng "Character DNA" (cấu tạo, bộ thủ, vai trò ngữ nghĩa và ngữ âm, nguồn gốc có nhãn mức độ tin cậy).
- Bộ thủ, đồ thị liên kết chữ, luyện viết theo thứ tự nét (Hanzi Writer), luyện phát âm (ghi âm chỉ xử lý trong máy).
- Flashcard 8 chế độ, ôn tập ngắt quãng (SRS 0/1/3/7/14/30/60 ngày), sổ lỗi sai, bài đọc, 12 dạng bài tập, học có hướng dẫn 10 bước và học nhanh.
- Xuất/nhập JSON, CSV và Anki; chế độ sáng/tối.

## Nhiều người dùng
- **Hồ sơ riêng:** mỗi người tạo hồ sơ (tên, biểu tượng, mã PIN tuỳ chọn). Tiến độ, lịch ôn, lỗi sai và ghi chú tách riêng theo hồ sơ.
- **Đồng bộ nhiều thiết bị (tuỳ chọn):** vào *Tài khoản & đồng bộ*, dán một GitHub token chỉ có quyền `gist`. Tiến độ được lưu vào một *secret gist* trong chính tài khoản GitHub của bạn. Token chỉ nằm trong bộ nhớ trình duyệt và chỉ được gửi tới `api.github.com`.
- Tạo token: GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → chọn duy nhất quyền **gist**.

### Giới hạn trung thực
- GitHub Pages là hosting tĩnh, nên không có máy chủ đăng nhập bằng email và mật khẩu. Mã PIN chỉ ngăn người khác dùng nhầm hồ sơ trên cùng máy, không phải bảo mật mạnh.
- Secret gist không hiện công khai, nhưng ai có đường link vẫn xem được. Đừng chia sẻ link đó.
- Khi đồng bộ, bản mới hơn sẽ thắng. Trước khi nhận dữ liệu từ xa, ứng dụng tự lưu một bản sao lưu.

## Quyền riêng tư
Không có API key trong mã nguồn. Ứng dụng không có phân tích hay theo dõi, và không gửi bản ghi âm ra ngoài. Dữ liệu học chỉ rời khỏi trình duyệt khi bạn bật đồng bộ GitHub.

## Nguồn và giấy phép
Xem `THIRD_PARTY_NOTICES.md`. Nội dung giải thích được viết lại, không sao chép nguyên văn giáo trình. Trang *Nguồn & hướng dẫn* trong ứng dụng có bảng độ phủ giáo trình và danh sách giới hạn.
