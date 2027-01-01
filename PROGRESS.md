# Progress & Handoff — Song Card on Photo App

Dokumen ini merangkum gambaran aplikasi, keputusan desain, arsitektur, dan progres terkini agar mudah dilanjutkan dari sesi/akun lain.

## 1. Gambaran Aplikasi

Aplikasi web statis berbasis **React 19 + Vite 6** (tanpa backend, tanpa login, siap deploy gratis di Netlify / GitHub Pages) untuk membuat gambar **Instagram Story (`9:16`)** atau **Persegi (`1:1`)** yang berisi **foto latar** dan **kartu-kartu lagu** bergaya stiker musik Instagram di sekitarnya.

- Referensi spesifikasi awal: [`spec-song-card-app-v2-en.md`](./spec-song-card-app-v2-en.md)
- Dokumentasi penggunaan: [`README.md`](./README.md)

## 2. Arsitektur & File Utama

```text
storymatcha/
├── index.html                  # Entry HTML (title: "Song Card on Photo")
├── package.json                # React 19, Vite 6, qrcode-generator
├── vite.config.js              # base: "./" untuk subpath GitHub Pages / Netlify
├── src/
│   ├── main.jsx                # Mount React root
│   ├── App.jsx                 # State utama, iTunes API search, handlers
│   ├── constants.js            # MAX_CARDS = 10, SEARCH_DEBOUNCE_MS = 400, helpers
│   ├── components/
│   │   ├── Header.jsx          # Sakelar mode editor: v1 | v2
│   │   ├── CanvasStage.jsx     # Kanvas foto, kartu drag-and-drop, 4 titik sudut, rotate, export bar, atur foto
│   │   └── EditorPanel.jsx     # Panel samping: Pencarian & Kartu (slider/angka, salin/tempel/mirror, ganti/hapus)
│   ├── utils/
│   │   ├── artwork.js          # SAMPLE_PHOTO_URL & 6 kartu contoh awal (createSampleCards)
│   │   ├── homography.js       # Math 8x8 linear solver, CSS matrix3d, project3DPoint
│   │   └── exportPng.js        # Render PNG 1080x1920 / 1080x1080 via Canvas 2D + homography warp
│   └── styles/
│       └── app.css             # Responsive CSS (PC & HP hingga 380px), solid #8C1B16 theme
```

## 3. Fitur & Keputusan Desain yang Sudah Diterapkan

- **Tema & Warna**:
  - Warna utama **solid `#8C1B16`** (tanpa warna tipis/semi-transparan pada tombol maupun header).
  - Tanpa logo, tanpa judul *StoryMatcha*, tanpa QR code, tanpa tema mingguan, dan tanpa deskripsi panjang di form.
  - Responsif di **PC dan HP** (hingga lebar `380px`) tanpa ada satu pun tombol yang disembunyikan.
- **Keadaan Awal**:
  - Langsung tampil dengan foto latar contoh dan **6 kartu contoh** (3 di kiri, 3 di kanan).
- **Unggah & Atur Foto**:
  - Klik/ketuk kanvas kosong atau tombol **`Unggah Foto`** (`JPG`/`PNG`), plus **`Hapus Foto`**.
  - Foto latar bisa digeser langsung di kanvas atau diatur melalui panel **`Atur Foto`** (**Ukuran Foto** `50%–250%`, **Posisi X**, **Posisi Y**, dan **`Reset Foto`**). Perubahan ikut terekspor ke PNG.
- **Pencarian Lagu (iTunes Search API)**:
  - Endpoint `https://itunes.apple.com/search?term=...&media=music&entity=song&country=ID&limit=10` langsung dari browser pengguna (*rate limit* per IP/perangkat pengguna).
  - *Debounce* `400 ms`, mendukung judul Jepang/romaji/Indonesia, sampul di-upgrade dari `100x100bb` ke `600x600bb`.
- **Kartu Lagu Bergaya Stiker Musik**:
  - Kartu putih ringkas dengan sampul persegi di kiri (dengan ikon 3-bar equalizer kecil di pojok kanan bawah sampul), judul tebal, artis abu-abu, dan cerita singkat opsional.
  - Tombol **`×`** untuk hapus berada di luar transformasi perspektif kartu sehingga selalu tegak dan tidak ikut miring.
  - Tombol **`↻`** untuk memutar kartu berada di **tengah atas** kartu (geser kiri/kanan).
  - Pada daftar **`Kartu`**, setiap kartu memiliki:
    - **`Ganti`** (mengganti lagu pada kartu tersebut lewat hasil pencarian tanpa mengubah posisi/perspektifnya) & **`Hapus`**.
    - **`Salin Format`**, **`Tempel Format`**, dan **`Tempel Mirror`** (menempelkan rotasi/perspektif secara cermin horizontal).
    - **`Pilih`** dan **`Reset`**.
- **Dua Mode Editor (`v1` & `v2`)**:
  - **`v1`**: atur **Rotasi** (`-45°..45°`), **Persp. Kiri-Kanan** (`-30°..30°`), dan **Persp. Atas-Bawah** (`-30°..30°`) dengan **slider + input angka**.
  - **`v2`**: atur **Rotasi** + tarik langsung **4 titik sudut** kartu di kanvas atau isi input angka `X`/`Y`:
    - Tahan **`Shift`** saat menarik sudut (atau **double-click / double-tap** titik sudut di HP hingga berubah menjadi **merah**) untuk memperbesar/memperkecil keempat sisi secara relatif tanpa merusak selisih sudut yang sudah ada.
    - Ketuk/klik di mana saja di luar titik sudut untuk membatalkan mode titik merah.
- **Ekspor & Bagikan**:
  - **`Bagikan Story`** (`navigator.share` dengan file PNG, fallback otomatis unduh PNG di desktop) dan **`Unduh PNG`** (`1080×1920` atau `1080×1080`).

## 4. Status Build Terakhir

- `npm.cmd run build` berjalan sukses tanpa error (`vite build` menghasilkan `dist/`).
- Untuk menjalankan dev server di Windows PowerShell:
  ```powershell
  npm.cmd run dev
  ```
