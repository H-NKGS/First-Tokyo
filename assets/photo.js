// 사진 줄이기와 WebP 만들기 (upload.html이 쓴다).
// 1) 사진을 캔버스에 다시 그린다: 위치·기종 같은 사진 정보(EXIF)는 여기서 빠진다.
// 2) 브라우저가 WebP를 직접 만들 수 있으면(크롬) 그걸 쓰고, 못 하면(사파리·아이폰) 함께 넣은
//    WebP 인코더(@jsquash/webp 1.5.0, Apache-2.0, assets/webp)로 만든다. 그것도 안 되면 JPEG.
(() => {
  const ENC_URL = new URL('webp/webp_enc.js', document.currentScript.src).href;
  const OPT = { quality: 80, target_size: 0, target_PSNR: 0, method: 4, sns_strength: 50, filter_strength: 60, filter_sharpness: 0, filter_type: 1, partitions: 0, segments: 4, pass: 1, show_compressed: 0, preprocessing: 0, autofilter: 0, partition_limit: 0, alpha_compression: 1, alpha_filtering: 1, alpha_quality: 100, lossless: 0, exact: 0, image_hint: 0, emulate_jpeg_size: 0, thread_level: 0, low_memory: 0, near_lossless: 100, use_delta_palette: 0, use_sharp_yuv: 0 };
  let native = null, wasm = null;
  const canNative = () => {
    if (native === null) { const c = document.createElement('canvas'); c.width = c.height = 2; native = c.toDataURL('image/webp').startsWith('data:image/webp'); }
    return native && !/[?&]forcewasm/.test(location.search);
  };
  const toBlob = (cv, type, q) => new Promise(res => cv.toBlob(res, type, q));
  async function webpWasm(cv, q) {
    if (!wasm) wasm = import(ENC_URL).then(m => m.default({ noInitialRun: true }));
    const mod = await wasm, id = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    const out = mod.encode(id.data, id.width, id.height, { ...OPT, quality: Math.round(q * 100) });
    if (!out) throw new Error('webp');
    return new Blob([out], { type: 'image/webp' });
  }
  async function encode(cv, q) {
    if (canNative()) { const b = await toBlob(cv, 'image/webp', q); if (b && b.type === 'image/webp') return { blob: b, x: 'webp', how: 'native' }; }
    try { return { blob: await webpWasm(cv, q), x: 'webp', how: 'wasm' }; }
    catch { return { blob: await toBlob(cv, 'image/jpeg', q), x: 'jpg', how: 'jpeg' }; }
  }
  // 한 장을 읽어 큰 사진(긴 쪽 max)과 작은 사진(긴 쪽 smallMax)을 만든다. 사진 방향(세로 사진)은 브라우저가 맞춰 그린다.
  window.shrinkPhoto = async function (file, max = 1800, smallMax = 520) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const W = img.naturalWidth, Hh = img.naturalHeight;
      const draw = m => { const r = Math.min(1, m / Math.max(W, Hh)), cv = document.createElement('canvas'); cv.width = Math.round(W * r); cv.height = Math.round(Hh * r); const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, 0, 0, cv.width, cv.height); return cv; };
      const bc = draw(max), big = await encode(bc, 0.8);
      const sc = draw(smallMax), small = big.x === 'webp' ? await encode(sc, 0.75) : { blob: await toBlob(sc, 'image/jpeg', 0.78), x: 'jpg' };
      if (small.x !== big.x) { small.blob = await toBlob(sc, 'image/jpeg', 0.78); big.blob = await toBlob(bc, 'image/jpeg', 0.82); big.x = small.x = 'jpg'; }
      return { big: big.blob, small: small.blob, x: big.x, w: bc.width, h: bc.height, how: big.how, srcW: W, srcH: Hh };
    } finally { URL.revokeObjectURL(url); }
  };
})();
