(function (root) {
  "use strict";

  const COLORS = {
    background: "#F4EDE0",
    surface: "#FBF7EE",
    surfaceAlt: "#EDE5D8",
    primary: "#1F3A5F",
    accent: "#A6412E",
    text: "#2A2420",
    muted: "#635850",
    border: "#E3D8C8"
  };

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

  function formatGrade(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(2).replace(/\.00$/, "") : "—";
  }

  function getAcademicTitle(data) {
    const stage = data.stage === "middle" ? "المتوسط" : "الثانوي";
    const year = {
      "1": "الأول",
      "2": "الثاني",
      "3": "الثالث"
    }[String(data.year)] || "";
    return year ? "الصف " + year + " " + stage : "المرحلة " + stage;
  }

  function generate(data) {
    const subjects = data && Array.isArray(data.subjects)
      ? data.subjects.filter(function (subject) {
          return subject && subject.name && Number.isFinite(Number(subject.grade));
        })
      : [];
    const summaryRows = data && Array.isArray(data.summaryRows)
      ? data.summaryRows.filter(function (row) {
          return row && row.label && row.value !== undefined && row.value !== null;
        })
      : [];
    if (!subjects.length && !summaryRows.length) {
      return Promise.reject(new Error("لا توجد مواد أو بيانات صالحة لإنشاء صورة النتيجة."));
    }

    const rows = subjects.length
      ? subjects.map(function (subject) {
          return {
            label: String(subject.name),
            value: formatGrade(subject.grade),
            meta: Number.isFinite(Number(subject.weight))
              ? "الوزن " + formatGrade(subject.weight) + (data.weightSuffix || "")
              : ""
          };
        })
      : summaryRows.map(function (row) {
          return {
            label: String(row.label),
            value: String(row.value),
            meta: row.meta ? String(row.meta) : ""
          };
        });

    const width = 1080;
    const padding = 68;
    const gap = 18;
    const columns = 2;
    const cardWidth = (width - padding * 2 - gap) / columns;
    const rowHeight = 108;
    const rowsCount = Math.ceil(rows.length / columns);
    const rowsTop = 650;
    const height = Math.max(1350, rowsTop + rowsCount * (rowHeight + 14) + 250);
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
    ctx.fillText(data.imageSubtitle || "نتيجتي الدراسية", width - padding, 165);

    roundedRect(ctx, padding, 215, width - padding * 2, 360, 30, COLORS.surface);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 27px Cairo, sans-serif";
    ctx.fillText(data.stageLabel || (data.stage ? getAcademicTitle(data) : "نتيجة حاسبة المعدل"), width - padding - 42, 275);

    const metaParts = [];
    if (data.termLabel) metaParts.push(data.termLabel);
    if (data.trackLabel) metaParts.push(data.trackLabel);
    if (metaParts.length) {
      ctx.font = "400 22px Cairo, sans-serif";
      ctx.fillText(metaParts.join(" • "), width - padding - 42, 318);
    }

    const resultValue = data.resultValue !== undefined && data.resultValue !== null
      ? String(data.resultValue)
      : formatGrade(data.gpa);
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.primary;
    ctx.font = resultValue.length > 20 ? "700 58px Cairo, sans-serif" : "700 96px Cairo, sans-serif";
    ctx.fillText(resultValue, width / 2, 445, width - padding * 2 - 50);
    ctx.fillStyle = COLORS.accent;
    ctx.font = "600 27px Cairo, sans-serif";
    ctx.fillText(data.resultLabel || "المعدل الموزون", width / 2, 500);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "400 21px Cairo, sans-serif";
    ctx.fillText(rows.length + (subjects.length ? " مادة" : " بند"), width / 2, 540);

    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.primary;
    ctx.font = "700 31px Cairo, sans-serif";
    ctx.fillText(data.detailsTitle || (subjects.length ? "تفاصيل المواد والدرجات" : "تفاصيل النتيجة"), width - padding, 620);

    rows.forEach(function (row, index) {
      const column = index % columns;
      const rowIndex = Math.floor(index / columns);
      const x = padding + (columns - 1 - column) * (cardWidth + gap);
      const y = rowsTop + rowIndex * (rowHeight + 14);
      roundedRect(ctx, x, y, cardWidth, rowHeight, 18, COLORS.surface);
      ctx.strokeStyle = COLORS.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, cardWidth - 2, rowHeight - 2);

      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.fillStyle = COLORS.text;
      ctx.font = "600 24px Cairo, sans-serif";
      ctx.fillText(row.label, x + cardWidth - 22, y + 39, cardWidth - 155);

      ctx.textAlign = "left";
      ctx.fillStyle = COLORS.primary;
      ctx.font = "700 26px Cairo, sans-serif";
      ctx.fillText(row.value, x + 22, y + 54, 220);

      if (row.meta) {
        ctx.textAlign = "right";
        ctx.fillStyle = COLORS.muted;
        ctx.font = "400 17px Cairo, sans-serif";
        ctx.fillText(row.meta, x + cardWidth - 22, y + 83, cardWidth - 44);
      }
    });

    const footerY = rowsTop + rowsCount * (rowHeight + 14) + 42;
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.primary;
    ctx.font = "600 26px Cairo, sans-serif";
    ctx.fillText("كل خطوة دراسية تصنع فرقاً", width / 2, footerY);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "400 20px Cairo, sans-serif";
    ctx.fillText("hayyze.pages.dev", width / 2, footerY + 43);

    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("تعذر إنشاء ملف الصورة."));
      }, "image/png");
    });
  }
  root.hayyizGenerateGpaShareImage = generate;
})(typeof window !== "undefined" ? window : globalThis);
