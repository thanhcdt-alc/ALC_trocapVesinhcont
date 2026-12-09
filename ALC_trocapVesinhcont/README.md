# Theo dõi thanh toán trợ cấp vệ sinh container (bản GitHub Pages)

Web tĩnh: ai mở link cũng thấy cùng một dữ liệu là file `data/latest.xlsx` trong kho này.
Không cần máy chủ, không cần cài gì.

## Đưa lên GitHub Pages (làm 1 lần)
1. Vào kho `ALC_trocapVesinhcont` trên GitHub → **Add file → Upload files**.
2. Kéo **toàn bộ nội dung** thư mục này vào: `index.html`, `app.js`, `.nojekyll`, thư mục `lib/` và `data/`.
   (File `.nojekyll` bị ẩn trên Windows thì bỏ qua cũng được.)
3. Bấm **Commit changes**.
4. **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → **Save**.
5. Sau 1–2 phút, web có ở địa chỉ `https://<tên-tổ-chức>.github.io/ALC_trocapVesinhcont/`

## Cập nhật dữ liệu hằng tuần
Trên web bấm **⬆ Cập nhật dữ liệu**, rồi làm 3 bước:
1. Chọn file Excel vừa xuất. Trang tự kiểm tra (số đề nghị, số lỗi), có thể bấm *Xem thử* trước.
2. Bấm **Lưu thành latest.xlsx**.
3. Bấm **Mở trang tải lên GitHub**, kéo `latest.xlsx` vào, ghi chú rồi bấm **Commit changes**.

Mọi người thấy dữ liệu mới sau khoảng 1–2 phút. Nút **Lịch sử** liệt kê các lần cập nhật (ai, lúc nào) và cho xem hoặc tải lại bản cũ.

## Cấu trúc
```
index.html          giao diện
app.js              kiểm tra lỗi + thống kê (CONFIG ở đầu file)
data/latest.xlsx    DỮ LIỆU CHUNG (thay file này để cập nhật)
lib/                thư viện đọc Excel dự phòng
```

## ⚠ Lưu ý bảo mật
Với tài khoản GitHub miễn phí, Pages **công khai trên Internet**: ai có link đều xem được, kể cả file
`data/latest.xlsx` (số tiền, tên nhân viên). Repo để Private cũng không che được trang Pages.
Chỉ GitHub Enterprise Cloud mới giới hạn Pages cho người trong tổ chức.
