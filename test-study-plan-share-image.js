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
const source = fs.readFileSync("./study-plan-share-image.js", "utf8");
const plannerSource = fs.readFileSync("./study-planner.js", "utf8");
const plannerPage = fs.readFileSync("./study-planner.html", "utf8");
assert.match(plannerPage, /id="sp2-share-plan"[^>]*>مشاركة بطاقة الخطة</,
  "planner toolbar exposes the share-card button");
assert.match(plannerPage, /<script src="study-plan-share-image\.js" defer><\/script>\s*<script src="study-planner\.js" defer><\/script>/,
  "study-planner.html must load the share image module before study-planner.js");
assert.match(plannerSource, /hayyizGenerateStudyPlanShareImage/);
assert.match(plannerSource, /navigator\.canShare\(\{ files: \[file\] \}\)/);
assert.match(plannerSource, /utm_source=share&utm_medium=share&utm_campaign=study_plan_card/,
  "shared text carries attributable campaign tags");
assert.match(plannerSource, /AbortError/, "cancelled native share is handled silently");
assert.match(plannerSource, /if \(!previous\) global\.dispatchEvent\(new Event\('hayyiz:study-plan-created'\)\)/,
  "study_plan_create fires only for the first plan, not recalculation");
assert.match(plannerSource, /hayyiz:study-plan-shared/);
const serviceWorker = fs.readFileSync("./sw.js", "utf8");
assert.match(serviceWorker, /'\.\/study-plan-share-image\.js'/);
vm.runInNewContext(source, { window, document, Blob, Promise, Number, Math, String, Array, Object, globalThis: window });

async function run() {
  assert.equal(typeof window.hayyizGenerateStudyPlanShareImage, "function");
  await assert.rejects(
    window.hayyizGenerateStudyPlanShareImage({ subjects: [] }),
    /لا توجد مواد/
  );

  const subjects = Array.from({ length: 10 }, (_, index) => ({
    name: "مادة " + (index + 1),
    plannedMinutes: 120 + index * 30
  }));
  subjects[0].name = "الرياضيات";
  subjects[1].name = "الفيزياء";
  const blob = await window.hayyizGenerateStudyPlanShareImage({
    planDays: 7,
    totalMinutes: subjects.reduce((sum, subject) => sum + subject.plannedMinutes, 0),
    nearestExamDays: 3,
    subjects
  });
  assert.equal(blob.type, "image/png");
  assert.equal(createdCanvas.width, 1080);
  assert.ok(createdCanvas.height >= 1350);
  assert.ok(drawnText.includes("خطتي قبل الاختبار"));
  assert.ok(drawnText.includes("باقي 3 أيام على أقرب اختبار"));
  assert.ok(drawnText.some((text) => text.includes("مدة الخطة: 7 أيام")));
  assert.ok(drawnText.some((text) => text.includes("10 مواد")), "3-10 subject count uses the few form");
  assert.ok(drawnText.includes("الرياضيات"));
  assert.ok(drawnText.includes("الفيزياء"));
  assert.ok(drawnText.includes("+ مادتان أخريان"), "subjects beyond the cap are summarized");
  assert.ok(drawnText.includes("hayyze.pages.dev"));

  // Arabic count forms: 1 / 2 / 11+ for days, subjects, hidden subjects and hours.
  async function cardText(data) {
    drawnText.length = 0;
    await window.hayyizGenerateStudyPlanShareImage(data);
    return drawnText.slice();
  }
  const one = await cardText({ planDays: 1, nearestExamDays: 1, subjects: [{ name: "رياضيات", plannedMinutes: 60 }] });
  assert.ok(one.includes("باقي يوم واحد على أقرب اختبار"));
  assert.ok(one.some((text) => text.includes("مدة الخطة: يوم واحد")));
  assert.ok(one.some((text) => text.includes("مادة واحدة")));
  assert.ok(one.some((text) => text.includes("ساعة مذاكرة")), "one hour uses the singular form");
  const two = await cardText({ planDays: 2, nearestExamDays: 2, subjects: [
    { name: "رياضيات", plannedMinutes: 120 }, { name: "فيزياء", plannedMinutes: 120 }] });
  assert.ok(two.includes("باقي يومان على أقرب اختبار"));
  assert.ok(two.some((text) => text.includes("مدة الخطة: يومان")));
  assert.ok(two.some((text) => text.includes("مادتان")));
  assert.ok(two.includes("ساعتان"), "two hours uses the dual form");
  const many = await cardText({ planDays: 11, nearestExamDays: 11,
    subjects: Array.from({ length: 11 }, (_, i) => ({ name: "مادة " + (i + 1), plannedMinutes: 660 })) });
  assert.ok(many.includes("باقي 11 يومًا على أقرب اختبار"));
  assert.ok(many.some((text) => text.includes("مدة الخطة: 11 يومًا")));
  assert.ok(many.some((text) => text.includes("11 مادة")), "11+ subject count uses the many form");
  assert.ok(many.includes("+ 3 مواد أخرى"), "hidden subjects use Arabic count forms");
  assert.ok(many.includes("11 ساعة"), "11+ hours uses the many form");
  console.log("Study plan share image tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
