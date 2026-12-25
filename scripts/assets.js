import fs from "node:fs";
import sharp from "sharp";
export async function prepare() {
  fs.mkdirSync("public/ocr", { recursive: true });
  for (const lang of ["chi_sim", "eng"])
    fs.copyFileSync(
      "node_modules/@tesseract.js-data/" +
        lang +
        "/4.0.0_best_int/" +
        lang +
        ".traineddata.gz",
      "public/ocr/" + lang + ".traineddata.gz",
    );
  for (const mode of ["", "-simd"]) {
    const f = "tesseract-core" + mode + "-lstm.wasm.js";
    fs.copyFileSync("node_modules/tesseract.js-core/" + f, "public/ocr/" + f);
  }
  fs.copyFileSync(
    "node_modules/tesseract.js/dist/worker.min.js",
    "public/ocr/worker.min.js",
  );
  for (const n of [192, 512])
    await sharp("public/mark.svg")
      .resize(n)
      .png()
      .toFile("public/icon-" + n + ".png");
}
