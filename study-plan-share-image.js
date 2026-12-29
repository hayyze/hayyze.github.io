(function (root) {
  "use strict";

  // بطاقة مشاركة خطة المذاكرة — modeled on gpa-share-image.js (same Hayyiz
  // identity). Only subject names the student entered are drawn; sharing is
  // always an explicit user action in study-planner.js.
  const COLORS = {
    background: "#F4EDE0",
    surface: "#FBF7EE",
    primary: "#1F3A5F",
    accent: "#A6412E",
    text: "#2A2420",
    muted: "#635850",
    border: "#E3D8C8"
  };
  const MAX_SUBJECTS = 8;

  function roundedRect(ctx, x, y, width, height, radius, fill) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function arabicCount(n, one, two, few, many, other) {
    if (n === 1) return one;
    if (n === 2) return two;
    const m = n % 100;
    if (m >= 3 && m <= 10) return n + " " + few;
    if (m >= 11) return n + " " + many;
    return n + " " + other;
  }
  const daysText = n => arabicCount(n, "يوم واحد", "يومان", "أيام", "يومًا", "يوم");

  function formatHours(minutes) {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    const hours = Math.floor(value / 60);
    const rest = value % 60;
    if (!hours) return rest + " دقيقة";
    const hourText = arabicCount(hours, "ساعة", "ساعتان", "ساعات", "ساعة", "ساعة");
    return rest ? hourText + " و" + rest + " دقيقة" : hourText;
  }

  function countdownText(days) {
    const value = Number(days);
    if (!Number.isFinite(value) || value < 0) return "";
    if (value === 0) return "أقرب اختبار اليوم";
    return "باقي " + daysText(value) + " على أقرب اختبار";
  }

  function generate(data) {
    const subjects = data && Array.isArray(data.subjects)
      ? data.subjects.filter(function (subject) {
          return subject && subject.name && Number(subject.plannedMinutes) > 0;
        })
      : [];
    if (!subjects.length) {
      return Promise.reject(new Error("لا توجد مواد مجدولة في الخطة لإنشاء بطاقة المشاركة."));
    }

    const shown = subjects.slice(0, MAX_SUBJECTS);
    const hiddenCount = subjects.length - shown.length;
    const totalMinutes = Number(data.totalMinutes) > 0
      ? Number(data.totalMinutes)
      : subjects.reduce(function (sum, subject) { return sum + Number(subject.plannedMinutes || 0); }, 0);
    const planDays = Math.max(0, Math.floor(Number(data.planDays) || 0));

    const width = 1080;
    const padding = 68;
    const rowHeight = 92;
    const subjectsTop = 700;
    const extraRow = hiddenCount > 0 ? rowHeight + 14 : 0;
    const height = Math.max(1350, subjectsTop + shown.length * (rowHeight + 14) + extraRow + 210);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return Promise.reject(new Error("تعذر تجهيز مساحة رسم الصورة."));

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);

    ctx.globalAlpha = 0.18;
    roundedRect(ctx, width - 245, 44, 150, 12, 6, COLORS.accent);
    roundedRect(ctx, 68, height - 86, 115, 10, 5, COLORS.primary);
    ctx.globalAlpha = 1;

    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.primary;
    ctx.font = "700 48px Cairo, sans-serif";
    ctx.fillText("حيز", width - padding, 118);

    ctx.fillStyle = COLORS.muted;
    ctx.font = "400 25px Cairo, sans-serif";
    ctx.fillText("منظم المذاكرة", width - padding, 165);

    roundedRect(ctx, padding, 215, width - padding * 2, 380, 30, COLORS.surface);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.primary;
    ctx.font = "700 64px Cairo, sans-serif";
    ctx.fillText("خطتي قبل الاختبار", width / 2, 325);

    const countdown = countdownText(data.nearestExamDays);
    if (countdown) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = "600 34px Cairo, sans-serif";
      ctx.fillText(countdown, width / 2, 400);
    }

    ctx.fillStyle = COLORS.text;
    ctx.font = "600 30px Cairo, sans-serif";
    const summary = [];
    if (planDays) summary.push("مدة الخطة: " + daysText(planDays));
    summary.push(formatHours(totalMinutes) + " مذاكرة مجدولة");
    summary.push(arabicCount(subjects.length, "مادة واحدة", "مادتان", "مواد", "مادة", "مادة"));
    ctx.fillText(summary.join(" • "), width / 2, 490);

    ctx.fillStyle = COLORS.muted;
    ctx.font = "400 23px Cairo, sans-serif";
    ctx.fillText("خطة جاهزة من مواعيد اختباراتي وساعاتي المتاحة", width / 2, 545);

    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.primary;
    ctx.font = "700 31px Cairo, sans-serif";
    ctx.fillText("موادي في الخطة", width - padding, 660);

    shown.forEach(function (subject, index) {
      const y = subjectsTop + index * (rowHeight + 14);
      roundedRect(ctx, padding, y, width - padding * 2, rowHeight, 18, COLORS.surface);
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.fillStyle = COLORS.text;
      ctx.font = "600 27px Cairo, sans-serif";
      ctx.fillText(String(subject.name), width - padding - 26, y + 58, width - padding * 2 - 260);

      ctx.textAlign = "left";
      ctx.fillStyle = COLORS.primary;
      ctx.font = "700 25px Cairo, sans-serif";
      ctx.fillText(formatHours(subject.plannedMinutes), padding + 26, y + 58, 220);
    });

    let footerY = subjectsTop + shown.length * (rowHeight + 14) + 48;
    if (hiddenCount > 0) {
      ctx.textAlign = "center";
      ctx.fillStyle = COLORS.muted;
      ctx.font = "500 24px Cairo, sans-serif";
      ctx.fillText("+ " + arabicCount(hiddenCount, "مادة أخرى", "مادتان أخريان", "مواد أخرى", "مادة أخرى", "مادة أخرى"), width / 2, footerY);
      footerY += rowHeight + 14;
    }

    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.primary;
    ctx.font = "600 26px Cairo, sans-serif";
    ctx.fillText("سوِّ خطتك قبل اختبارك", width / 2, footerY + 30);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "400 20px Cairo, sans-serif";
    ctx.fillText("hayyze.pages.dev", width / 2, footerY + 73);

    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("تعذر إنشاء ملف الصورة."));
      }, "image/png");
    });
  }

  root.hayyizGenerateStudyPlanShareImage = generate;
})(typeof window !== "undefined" ? window : globalThis);
