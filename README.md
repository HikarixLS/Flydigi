# Flydigi Dune Fox — Bộ Công Cụ Chẩn Đoán Phần Cứng & Đồng Bộ Rung

Ứng dụng web hiệu năng cao (Zero-Lag 60–500Hz) xây dựng bằng **React (Vite)**, **Tailwind CSS** và **Lucide Icons** với giao diện tiếng Việt phong cách Dark Mode / Gaming, thiết kế chuyên biệt cho tay cầm **Flydigi Dune Fox**.

## Tính năng chính

### 1. Test Phần Cứng & Chẩn Đoán Hall Effect (Gamepad API)
- **Mô phỏng tay cầm trực quan (SVG Live Visualizer):** Hiển thị trạng thái bấm nút theo thời gian thực (ABXY, 4 hướng D-Pad, LB/RB, LT/RT, L3/R3, View, Menu, Home) và chuyển động 2 cần analog qua DOM refs không gây re-render React.
- **Đồ thị Joystick Hall Effect & Sai số độ tròn (Circularity Test):** Hai khung `<canvas>` độ phân giải cao cho Left Stick và Right Stick, vẽ vết di chuyển, tọa độ `X/Y` 4 chữ số thập phân và tính sai số độ tròn (%) trên 16 góc phần tư.
- **Thước đo cò Hall Effect 255 mức:** Hiển thị trực tiếp giá trị `0–255` song song với phần trăm `0.0%–100.0%` cho `LT` và `RT`.
- **Đo Polling Rate & Độ trễ đầu vào trực tiếp:** Đo chu kỳ phản hồi thực tế (`Hz` và `ms`) bằng `performance.now()`, hỗ trợ kiểm chứng kết nối USB-C (`500Hz`), Dongle 2.4GHz (`400Hz`) và Bluetooth 5.3 (`125Hz`).

### 2. Rung Đồng Bộ Theo Nhịp Bass (Bass-Only Music Rumble)
- **3 nguồn đầu vào âm thanh:**
  - **File nhạc từ máy:** Hỗ trợ kéo-thả/chọn `.mp3`, `.wav`, `.ogg`, `.flac` kèm trình phát đầy đủ (Play/Pause, tua thời gian, âm lượng).
  - **Âm thanh Tab trình duyệt:** Thu âm thanh trực tiếp từ YouTube, Spotify, Zing MP3... qua `getDisplayMedia` (tự động giải phóng track video để tiết kiệm CPU/GPU).
  - **Micro:** Thu âm loa ngoài qua `getUserMedia`.
- **Chỉ tách dải Bass (20Hz – 80~180Hz) & loại bỏ Mid/Treble:** Dùng `AnalyserNode` (`fftSize = 512`, `smoothingTimeConstant = 0.55`) để chỉ lấy năng lượng dải siêu trầm/trầm đưa vào **Motor Trái (`strongMagnitude`)**, mặc định tắt Motor Phải (`weakMagnitude = 0`) nhằm triệt tiêu rung rè từ vocal/hi-hat (kèm công tắc tùy chọn *Cộng hưởng thêm Motor Phải theo nhịp Bass*).
- **Visualizer Bass 60fps & Bass VU Meter:** Tô sáng vùng Bass đang kích hoạt rung (`#D9B382`) với vạch cắt tần số rõ ràng và làm mờ dải Mid/Treble bị loại bỏ.
- **Preset 1-click & 4 bộ điều khiển tinh chỉnh:** *Vinahouse / EDM Punch*, *Deep Sub-Bass / Trap*, *Pop / Acoustic Kick*, *Tắt rung (Pause Rumble)*.

### 3. Test Motor Rung Thủ Công (Manual Dual-Rumble)
- Kiểm tra độc lập **Motor Trái / Nặng (Strong)** (`0–100%`), **Motor Phải / Nhẹ (Weak)** (`0–100%`), **Thời gian rung** (`100–3000ms`), và **Kiểu Xung Nhịp (Pulse Pattern)**.

### 4. Cấu Hình Phần Cứng & WebHID Packet Sniffer (`navigator.hid`)
- Kết nối trực tiếp qua USB-C bằng WebHID, hiển thị metadata (`productName`, `vendorId`, `productId`, danh sách `collections` để nhận diện interface `usagePage >= 0xFF00`).
- Theo dõi gói tin thô `inputreport` theo thời gian thực (Pause/Resume, Clear, xuất file `.txt`).
- Gửi lệnh Hex tùy chỉnh (`sendReport`, tự động đệm 32/64 bytes) và quản lý **Command Presets** lưu cục bộ trong `localStorage`.

---

## Yêu cầu trình duyệt

- **Google Chrome** hoặc **Microsoft Edge** (phiên bản mới nhất trên Windows/macOS/Linux) để hỗ trợ đầy đủ **Gamepad API**, **Web Audio API**, `getDisplayMedia` và **WebHID API**.
- **WebHID** yêu cầu chạy trên môi trường bảo mật **`https://`** hoặc **`http://localhost`**.
- Tay cầm cần ở chế độ **X-Input** (qua cáp USB-C hoặc Receiver 2.4GHz) và bấm một nút bất kỳ để trình duyệt kích hoạt Gamepad API.

---

## Hướng dẫn cài đặt & chạy cục bộ

```bash
# 1. Cài đặt các gói phụ thuộc
npm install

# 2. Chạy môi trường phát triển (Dev Server)
npm run dev

# 3. Build bản production
npm run build
```
