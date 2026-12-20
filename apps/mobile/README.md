# Nihongo mobile

PWA cho iPhone: Vue 3 + Ionic + SQLite WASM (OPFS). Mới có màn Tra từ. Lệnh chạy: xem README ở gốc repo.

- Cần HTTPS (hoặc localhost) để lưu từ điển và chạy offline. Chỉ mở được ở một tab mỗi lúc.
- Dữ liệu người dùng nằm ở `/user.sqlite` trong OPFS, gắn với địa chỉ web; từ điển là file riêng, khi `npm run seed:mobile` ra phiên bản mới thì app tải ở phía sau và dùng từ lần mở kế tiếp.
