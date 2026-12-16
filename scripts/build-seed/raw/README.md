# Dữ liệu nguồn cho ETL (không commit)

Thư mục này chứa các file dữ liệu gốc để sinh `seed.sqlite`. **Không commit** các file này
(đã nằm trong `.gitignore`) vì dung lượng lớn và có ràng buộc giấy phép riêng.

## Cách chạy

- Build thử với dữ liệu mẫu (fixtures, không cần tải gì):
  ```powershell
  $env:SEED_SAMPLE='1'; npm run build:seed
  ```
- Build đầy đủ: tải các file dưới đây vào thư mục này rồi:
  ```powershell
  npm run build:seed
  ```

## Các file cần tải

| File đặt vào đây | Nguồn | Giấy phép |
|-----------------|-------|-----------|
| `JMdict_e.xml` | JMdict (bản English-only) — http://www.edrdg.org/jmdict/edict_doc.html (giải nén `JMdict_e.gz`). Phải là file gốc còn thẻ `<ent_seq>` (dùng làm `words.id`); bản đã lược thẻ sẽ làm build lỗi. | CC BY-SA 4.0 — © EDRDG |
| `kanjidic2.xml` | KANJIDIC2 — http://www.edrdg.org/kanjidic/kanjidic2.xml.gz (giải nén) | CC BY-SA 4.0 — © EDRDG |
| `openjlpt-n5.json`, `openjlpt-n4.json` | OpenJLPT **vocab** theo cấp — https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n5.json (và `n4.json`). Cấp JLPT + câu ví dụ (Tatoeba) + furigana cho từ vựng. | CC BY-SA 4.0 (ví dụ: Tatoeba CC BY) |
| `openjlpt-n3.json`, `openjlpt-n2.json`, `openjlpt-n1.json` | OpenJLPT **vocab** N3–N1 — https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n3.json (và `n2.json`, `n1.json`) | CC BY-SA 4.0 (ví dụ: Tatoeba CC BY) |
| `openjlpt-kanji-n5.json` … `openjlpt-kanji-n1.json` | OpenJLPT **kanji** theo cấp — https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/n5.json (và `n4.json` … `n1.json`). Cấp JLPT cho kanji (thay KANJIDIC2 old-jlpt). | CC BY-SA 4.0 |
| `kanjivg.xml` | KanjiVG file gộp — https://github.com/KanjiVG/kanjivg/releases (tải `kanjivg-YYYYMMDD.xml.gz`, giải nén, đổi tên thành `kanjivg.xml`). Thứ tự nét cho animation viết kanji. | CC BY-SA 3.0 — © Ulrich Apel |
| `openjlpt.sqlite` | OpenJLPT bản SQLite — https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/openjlpt.sqlite. Không nạp trực tiếp; chỉ dùng làm nguồn để dịch ngữ pháp N2/N1 sang `content/grammar-n2.json`, `content/grammar-n1.json`. | CC BY-SA 4.0 |

Tải nhanh OpenJLPT:
```powershell
curl -o scripts/build-seed/raw/openjlpt-n5.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n5.json
curl -o scripts/build-seed/raw/openjlpt-n4.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n4.json
curl -o scripts/build-seed/raw/openjlpt-kanji-n5.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/n5.json
curl -o scripts/build-seed/raw/openjlpt-kanji-n4.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/n4.json
curl -o scripts/build-seed/raw/openjlpt-n3.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n3.json
curl -o scripts/build-seed/raw/openjlpt-kanji-n3.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/n3.json
curl -o scripts/build-seed/raw/openjlpt-n2.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n2.json
curl -o scripts/build-seed/raw/openjlpt-kanji-n2.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/n2.json
curl -o scripts/build-seed/raw/openjlpt-n1.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/vocab/n1.json
curl -o scripts/build-seed/raw/openjlpt-kanji-n1.json https://cdn.jsdelivr.net/gh/evanclan/OpenJLPT@main/data/json/kanji/n1.json
```

## Giấy phép & ghi công

- JMdict / KANJIDIC2 là tài sản của **Electronic Dictionary Research and Development Group (EDRDG)**,
  dùng theo giấy phép **CC BY-SA 4.0**. App phải hiển thị ghi công (xem màn "Nguồn dữ liệu").
- **KanjiVG** (http://kanjivg.tagaini.net) theo **CC BY-SA 3.0**, © Ulrich Apel.
- **OpenJLPT** (evanclan/OpenJLPT) theo **CC BY-SA 4.0**; câu ví dụ gốc từ **Tatoeba** (**CC BY 2.0 FR**).
- `content/grammar-n4.json`, `content/grammar-n3.json`, `content/grammar-n2.json`, `content/grammar-n1.json` là bản dịch tiếng Việt có chỉnh sửa từ grammar của OpenJLPT, phát hành theo **CC BY-SA 4.0**.
- JLPT **không công bố danh sách chính thức**; list dùng ở đây là của cộng đồng, có thể sai số nhỏ.
