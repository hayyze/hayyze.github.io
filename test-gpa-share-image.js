"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const drawnText = [];
const context2d = new Proxy({
  fillText(text) { drawnText.push(String(text)); },
  measureText() { return { width: 10 }; }
}, {
  get(target, key) {
    if (key in target) return target[key];
    return function () {};
  },
  set(target, key, value) { target[key] = value; return true; }
});

let createdCanvas;
const document = {
  createElement(tag) {
    assert.equal(tag, "canvas");
    createdCanvas = {
      width: 0,
      height: 0,
      getContext(type) {
        assert.equal(type, "2d");
        return context2d;
      },
      toBlob(callback, type) {
        assert.equal(type, "image/png");
        callback(new Blob(["test-image"], { type }));
      }
    };
    return createdCanvas;
  }
};
const window = {};
const source = fs.readFileSync("./gpa-share-image.js", "utf8");
const gpaSource = fs.readFileSync("./gpa.js", "utf8");
assert.match(gpaSource, /ensureShareButtons\(resultBox, gpa\.toFixed\(2\), "المعدل الموزون",/);
assert.match(gpaSource, /navigator\.canShare\(\{ files: \[file\] \}\)/);
assert.match(gpaSource, /downloadGpaShareImage\(blob\)/);
const weightedPage = fs.readFileSync("./weighted.html", "utf8");
assert.match(weightedPage, /<script src="gpa-share-image\.js"><\/script>\s*<script src="gpa\.js"><\/script>/,
  "weighted.html must load the image module before gpa.js");
assert.match(gpaSource, /ensureShareButtons\(weightedResult, sum\.toFixed\(2\), "النسبة الموزونة", \{/,
  "weighted admission results must include an image snapshot");
assert.match(gpaSource, /imageSubtitle: "نتيجتي في المعدل التراكمي للثانوية"/,
  "cumulative GPA results must include an image snapshot");
assert.match(gpaSource, /detailsTitle: "تفاصيل المعدلات السنوية"/,
  "cumulative image must identify yearly GPA details");
assert.match(gpaSource, /renderRequiredResult\(resultBox, res, targetMode, targetIdx\)/,
  "required-score rendering must receive target mode and index explicitly");
assert.match(gpaSource, /function renderRequiredResult\(box, res, targetMode, targetIdx\)/,
  "required-score rendering must not reference caller-local target variables");
assert.match(gpaSource, /imageSubtitle: "نتيجتي في القبول الجامعي"/,
  "required-score results must include an image snapshot");
assert.match(gpaSource, /files: \[file\]/, "native sharing must attach the generated image file");
assert.match(gpaSource, /مشاركة النتيجة/, "image sharing must be the primary result action");

for (const page of [
  "first-intermediate.html",
  "second-intermediate.html",
  "third-intermediate.html",
  "first-secondary.html",
  "second-secondary.html",
  "third-secondary.html",
  "cumulative.html",
  "required-score.html"
]) {
  const html = fs.readFileSync("./" + page, "utf8");
  assert.match(html, /<script src="gpa-share-image\.js"><\/script>\s*<script src="gpa\.js"><\/script>/, page + " must load the image module before gpa.js");
}
const serviceWorker = fs.readFileSync("./sw.js", "utf8");
assert.match(serviceWorker, /heez-v1\.11\.27/);
assert.match(serviceWorker, /'\.\/gpa-share-image\.js'/);
vm.runInNewContext(source, { window, document, Blob, Promise, Number, Math, String, Array, Object, globalThis: window });

async function run() {
  assert.equal(typeof window.hayyizGenerateGpaShareImage, "function");
  await assert.rejects(
    window.hayyizGenerateGpaShareImage({ subjects: [] }),
    /لا توجد مواد/
  );

  const snapshot = {
    stage: "secondary",
    year: "2",
    termLabel: "الفصل الدراسي الأول",
    trackLabel: "المسار العام",
    gpa: 96.45,
    resultLabel: "النسبة الموزونة",
    weightSuffix: "%",
    subjects: [
      { name: "الرياضيات", grade: 98, weight: 2 },
      { name: "اللغة العربية", grade: 95, weight: 1 },
      { name: "اللغة الإنجليزية", grade: 97, weight: 1 }
    ]
  };
  const blob = await window.hayyizGenerateGpaShareImage(snapshot);
  assert.equal(blob.type, "image/png");
  assert.ok(createdCanvas.width >= 1080);
  assert.ok(createdCanvas.height >= 1350);
  assert.ok(drawnText.includes("96.45"));
  assert.ok(drawnText.includes("تفاصيل المواد والدرجات"));
  assert.ok(drawnText.includes("الرياضيات"));
  assert.ok(drawnText.includes("اللغة العربية"));
  assert.ok(drawnText.includes("اللغة الإنجليزية"));
  assert.ok(drawnText.some((text) => text.includes("المسار العام")));
  assert.ok(drawnText.includes("النسبة الموزونة"));
  await window.hayyizGenerateGpaShareImage({ ...snapshot, scoreText: "الهدف متحقق", detailsTitle: "تفاصيل المعدلات السنوية" });
  assert.ok(drawnText.includes("الوزن 2%"));
  assert.ok(drawnText.includes("الهدف متحقق"));
  assert.ok(drawnText.includes("تفاصيل المعدلات السنوية"));
  console.log("GPA share image tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
