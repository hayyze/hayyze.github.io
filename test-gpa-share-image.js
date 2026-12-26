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
  assert.ok(drawnText.includes("المسار العام"));
  console.log("GPA share image tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
