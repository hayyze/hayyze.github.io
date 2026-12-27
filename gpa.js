var hayyizStorage = (typeof window !== 'undefined' && window.hayyizStorage) || (typeof localStorage !== 'undefined' ? localStorage : undefined);
/* gpa.js - محرك منظومة حاسبات المعدل الشامل لمنصة حيز */
(function () {
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ===== بيانات المرحلة المتوسطة =====
  const MIDDLE_SUBJECTS = {
    "1": { // أول متوسط
      "1": [
        { name: "القرآن الكريم والدراسات الإسلامية", weight: 5 },
        { name: "اللغة العربية", weight: 5 },
        { name: "الدراسات الاجتماعية", weight: 3 },
        { name: "الرياضيات", weight: 6 },
        { name: "العلوم", weight: 4 },
        { name: "اللغة الإنجليزية", weight: 4 },
        { name: "المهارات الرقمية", weight: 2 },
        { name: "التربية الفنية", weight: 2 },
        { name: "التربية البدنية", weight: 2 },
        { name: "المهارات الحياتية والأسرية", weight: 1 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 },
        { name: "النشاط", weight: 1 }
      ],
      "2": [
        { name: "القرآن الكريم والدراسات الإسلامية", weight: 5 },
        { name: "اللغة العربية", weight: 5 },
        { name: "الدراسات الاجتماعية", weight: 3 },
        { name: "الرياضيات", weight: 6 },
        { name: "العلوم", weight: 4 },
        { name: "اللغة الإنجليزية", weight: 4 },
        { name: "المهارات الرقمية", weight: 2 },
        { name: "التربية الفنية", weight: 2 },
        { name: "التربية البدنية", weight: 2 },
        { name: "المهارات الحياتية والأسرية", weight: 1 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 },
        { name: "النشاط", weight: 1 }
      ]
    },
    "2": { // ثاني متوسط
      "1": [
        { name: "القرآن الكريم والدراسات الإسلامية", weight: 5 },
        { name: "اللغة العربية", weight: 5 },
        { name: "الدراسات الاجتماعية", weight: 3 },
        { name: "الرياضيات", weight: 6 },
        { name: "العلوم", weight: 4 },
        { name: "اللغة الإنجليزية", weight: 4 },
        { name: "المهارات الرقمية", weight: 2 },
        { name: "التربية الفنية", weight: 2 },
        { name: "التربية البدنية", weight: 2 },
        { name: "المهارات الحياتية والأسرية", weight: 1 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 },
        { name: "النشاط", weight: 1 }
      ],
      "2": [
        { name: "القرآن الكريم والدراسات الإسلامية", weight: 5 },
        { name: "اللغة العربية", weight: 5 },
        { name: "الدراسات الاجتماعية", weight: 3 },
        { name: "الرياضيات", weight: 6 },
        { name: "العلوم", weight: 4 },
        { name: "اللغة الإنجليزية", weight: 4 },
        { name: "المهارات الرقمية", weight: 2 },
        { name: "التربية الفنية", weight: 2 },
        { name: "التربية البدنية", weight: 2 },
        { name: "المهارات الحياتية والأسرية", weight: 1 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 },
        { name: "النشاط", weight: 1 }
      ]
    },
    "3": { // ثالث متوسط
      "1": [
        { name: "القرآن الكريم والدراسات الإسلامية", weight: 5 },
        { name: "اللغة العربية", weight: 4 },
        { name: "الدراسات الاجتماعية", weight: 2 },
        { name: "الرياضيات", weight: 6 },
        { name: "العلوم", weight: 4 },
        { name: "اللغة الإنجليزية", weight: 4 },
        { name: "المهارات الرقمية", weight: 2 },
        { name: "التربية الفنية", weight: 2 },
        { name: "التربية البدنية", weight: 2 },
        { name: "المهارات الحياتية والأسرية", weight: 1 },
        { name: "التفكير الناقد", weight: 2 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 },
        { name: "النشاط", weight: 1 }
      ],
      "2": [
        { name: "القرآن الكريم والدراسات الإسلامية", weight: 5 },
        { name: "اللغة العربية", weight: 4 },
        { name: "الدراسات الاجتماعية", weight: 2 },
        { name: "الرياضيات", weight: 6 },
        { name: "العلوم", weight: 4 },
        { name: "اللغة الإنجليزية", weight: 4 },
        { name: "المهارات الرقمية", weight: 2 },
        { name: "التربية الفنية", weight: 2 },
        { name: "التربية البدنية", weight: 2 },
        { name: "المهارات الحياتية والأسرية", weight: 1 },
        { name: "التفكير الناقد", weight: 2 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 },
        { name: "النشاط", weight: 1 }
      ]
    }
  };

  // ===== بيانات المرحلة الثانوية =====
  const SECONDARY_SUBJECTS = {
    "1": {
      "1": [
        { name: "القرآن الكريم وتفسيره", weight: 4 },
        { name: "الرياضيات", weight: 5 },
        { name: "اللغة الإنجليزية", weight: 5 },
        { name: "التقنية الرقمية", weight: 3 },
        { name: "الأحياء", weight: 3 },
        { name: "الكيمياء", weight: 3 },
        { name: "الكفايات اللغوية", weight: 4 },
        { name: "التفكير الناقد", weight: 3 },
        { name: "التربية الصحية والبدنية", weight: 2 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 }
      ],
      "2": [
        { name: "الرياضيات", weight: 5 },
        { name: "اللغة الإنجليزية", weight: 5 },
        { name: "التقنية الرقمية", weight: 3 },
        { name: "الفيزياء", weight: 3 },
        { name: "علم البيئة", weight: 2 },
        { name: "الكفايات اللغوية", weight: 3 },
        { name: "الحديث", weight: 2 },
        { name: "المعرفة المالية", weight: 2 },
        { name: "الدراسات الاجتماعية", weight: 3 },
        { name: "التربية المهنية", weight: 2 },
        { name: "التربية الصحية والبدنية", weight: 2 },
        { name: "السلوك", weight: 1 },
        { name: "المواظبة", weight: 5 }
      ]
    },
    "2": {
      general: {
        "1": [
          { name: "الرياضيات", weight: 5 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الكيمياء", weight: 5 },
          { name: "الأحياء", weight: 4 },
          { name: "الفيزياء", weight: 4 },
          { name: "الكفايات اللغوية", weight: 4 },
          { name: "التاريخ", weight: 3 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "الرياضيات", weight: 5 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الكيمياء", weight: 5 },
          { name: "الأحياء", weight: 4 },
          { name: "التوحيد", weight: 2 },
          { name: "التقنية الرقمية", weight: 4 },
          { name: "الفنون", weight: 2 },
          { name: "اللياقة والثقافة الصحية", weight: 3 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      cs: {
        "1": [
          { name: "التوحيد", weight: 3 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الرياضيات", weight: 5 },
          { name: "الكيمياء", weight: 5 },
          { name: "الفيزياء", weight: 5 },
          { name: "الأحياء", weight: 4 },
          { name: "علم البيانات", weight: 3 },
          { name: "الهندسة", weight: 3 },
          { name: "إنترنت الأشياء", weight: 3 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "التوحيد", weight: 3 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الرياضيات", weight: 5 },
          { name: "الكيمياء", weight: 5 },
          { name: "الفيزياء", weight: 5 },
          { name: "الأحياء", weight: 4 },
          { name: "علم البيانات", weight: 3 },
          { name: "الهندسة", weight: 3 },
          { name: "إنترنت الأشياء", weight: 3 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      health: {
        "1": [
          { name: "التوحيد", weight: 3 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الرياضيات", weight: 5 },
          { name: "الكيمياء", weight: 5 },
          { name: "الفيزياء", weight: 5 },
          { name: "الأحياء", weight: 4 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "التقنية الرقمية", weight: 3 },
          { name: "مبادئ العلوم الصحية", weight: 4 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "التوحيد", weight: 3 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الرياضيات", weight: 5 },
          { name: "الكيمياء", weight: 5 },
          { name: "الفيزياء", weight: 5 },
          { name: "الأحياء", weight: 4 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "التقنية الرقمية", weight: 3 },
          { name: "مبادئ العلوم الصحية", weight: 4 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      business: {
        "1": [
          { name: "التوحيد", weight: 3 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "مقدمة في الأعمال", weight: 4 },
          { name: "الإدارة المالية", weight: 4 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "التاريخ", weight: 5 },
          { name: "التقنية الرقمية", weight: 3 },
          { name: "مبادئ الإدارة", weight: 4 },
          { name: "الفنون", weight: 3 },
          { name: "صناعة القرار في الأعمال", weight: 3 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "التوحيد", weight: 3 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "مقدمة في الأعمال", weight: 4 },
          { name: "الإدارة المالية", weight: 4 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "التاريخ", weight: 5 },
          { name: "التقنية الرقمية", weight: 3 },
          { name: "مبادئ الإدارة", weight: 4 },
          { name: "الفنون", weight: 3 },
          { name: "صناعة القرار في الأعمال", weight: 3 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      sharia: {
        "1": [
          { name: "التوحيد", weight: 3 },
          { name: "القرآن الكريم", weight: 4 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "التقنية الرقمية", weight: 3 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "التاريخ", weight: 5 },
          { name: "الحديث", weight: 3 },
          { name: "علوم القرآن", weight: 3 },
          { name: "التفسير", weight: 3 },
          { name: "الفنون", weight: 3 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "التوحيد", weight: 3 },
          { name: "القرآن الكريم", weight: 4 },
          { name: "الكفايات اللغوية", weight: 3 },
          { name: "التقنية الرقمية", weight: 3 },
          { name: "اللياقة والثقافة الصحية", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 5 },
          { name: "التاريخ", weight: 5 },
          { name: "الحديث", weight: 3 },
          { name: "علوم القرآن", weight: 3 },
          { name: "التفسير", weight: 3 },
          { name: "الفنون", weight: 3 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      }
    },
    "3": {
      general: {
        "1": [
          { name: "الرياضيات", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الكيمياء", weight: 3 },
          { name: "الفيزياء", weight: 5 },
          { name: "علوم الأرض والفضاء", weight: 3 },
          { name: "التقنية الرقمية", weight: 2 },
          { name: "التربية الصحية والبدنية", weight: 3 },
          { name: "البحث ومصادر المعلومات", weight: 2 },
          { name: "المجال الاختياري", weight: 5 },
          { name: "النشاط", weight: 1 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "الرياضيات", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الفيزياء", weight: 5 },
          { name: "علوم الأرض والفضاء", weight: 3 },
          { name: "الفقه", weight: 2 },
          { name: "الدراسات الأدبية", weight: 2 },
          { name: "الدراسات النفسية والاجتماعية", weight: 2 },
          { name: "المواطنة الرقمية", weight: 2 },
          { name: "الجغرافيا", weight: 2 },
          { name: "المهارات الحياتية", weight: 2 },
          { name: "المجال الاختياري", weight: 2 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      cs: {
        "1": [
          { name: "الرياضيات", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الكيمياء", weight: 3 },
          { name: "الفيزياء", weight: 5 },
          { name: "علوم الأرض والفضاء", weight: 3 },
          { name: "الدراسات الأدبية", weight: 2 },
          { name: "الذكاء الاصطناعي", weight: 2 },
          { name: "الأمن السيبراني", weight: 2 },
          { name: "التصميم الهندسي", weight: 3 },
          { name: "البحث ومصادر المعلومات", weight: 2 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "الرياضيات", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الفيزياء", weight: 5 },
          { name: "علوم الأرض والفضاء", weight: 3 },
          { name: "الفقه", weight: 2 },
          { name: "الذكاء الاصطناعي", weight: 3 },
          { name: "هندسة البرمجيات", weight: 3 },
          { name: "المهارات الحياتية", weight: 2 },
          { name: "التربية الصحية والبدنية", weight: 3 },
          { name: "مشروع التخرج", weight: 2 },
          { name: "النشاط", weight: 1 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      health: {
        "1": [
          { name: "الرياضيات", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الكيمياء", weight: 3 },
          { name: "الفيزياء", weight: 5 },
          { name: "علوم الأرض والفضاء", weight: 3 },
          { name: "الدراسات الأدبية", weight: 2 },
          { name: "الرعاية الصحية", weight: 3 },
          { name: "أنظمة جسم الإنسان", weight: 3 },
          { name: "الإحصاء", weight: 2 },
          { name: "البحث ومصادر المعلومات", weight: 2 },
          { name: "النشاط", weight: 1 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "الرياضيات", weight: 4 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الفيزياء", weight: 5 },
          { name: "علوم الأرض والفضاء", weight: 3 },
          { name: "الفقه", weight: 2 },
          { name: "الرعاية الصحية", weight: 3 },
          { name: "أنظمة جسم الإنسان", weight: 2 },
          { name: "المهارات الحياتية", weight: 2 },
          { name: "التربية الصحية والبدنية", weight: 3 },
          { name: "مشروع التخرج", weight: 2 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      business: {
        "1": [
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الفقه", weight: 2 },
          { name: "الدراسات الأدبية", weight: 2 },
          { name: "مبادئ الإدارة", weight: 3 },
          { name: "إدارة الفعاليات", weight: 4 },
          { name: "تخطيط الحملات التسويقية", weight: 3 },
          { name: "مبادئ القانون", weight: 3 },
          { name: "الإحصاء", weight: 2 },
          { name: "الجغرافيا", weight: 2 },
          { name: "التربية الصحية والبدنية", weight: 3 },
          { name: "البحث ومصادر المعلومات", weight: 2 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الدراسات النفسية والاجتماعية", weight: 2 },
          { name: "الدراسات البلاغية والنقدية", weight: 3 },
          { name: "إدارة الفعاليات", weight: 3 },
          { name: "تخطيط الحملات التسويقية", weight: 4 },
          { name: "السكرتارية والإدارة المكتبية", weight: 3 },
          { name: "مبادئ القانون", weight: 4 },
          { name: "تطبيقات في القانون", weight: 2 },
          { name: "المواطنة الرقمية", weight: 2 },
          { name: "المهارات الحياتية", weight: 2 },
          { name: "مشروع التخرج", weight: 2 },
          { name: "النشاط", weight: 1 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      },
      sharia: {
        "1": [
          { name: "القرآن الكريم", weight: 5 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "التفسير", weight: 2 },
          { name: "الفقه 1", weight: 2 },
          { name: "مصطلح الحديث", weight: 2 },
          { name: "الدراسات الأدبية", weight: 2 },
          { name: "مبادئ القانون", weight: 3 },
          { name: "المواطنة الرقمية", weight: 2 },
          { name: "الجغرافيا", weight: 2 },
          { name: "المهارات الحياتية", weight: 2 },
          { name: "التربية الصحية والبدنية", weight: 3 },
          { name: "البحث ومصادر المعلومات", weight: 2 },
          { name: "النشاط", weight: 1 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ],
        "2": [
          { name: "القرآن الكريم", weight: 5 },
          { name: "اللغة الإنجليزية", weight: 4 },
          { name: "الفقه 2", weight: 4 },
          { name: "أصول الفقه", weight: 2 },
          { name: "الفرائض", weight: 2 },
          { name: "الدراسات النفسية والاجتماعية", weight: 2 },
          { name: "الدراسات البلاغية والنقدية", weight: 3 },
          { name: "مبادئ القانون", weight: 4 },
          { name: "تطبيقات في القانون", weight: 2 },
          { name: "مشروع التخرج", weight: 2 },
          { name: "النشاط", weight: 2 },
          { name: "السلوك", weight: 1 },
          { name: "المواظبة", weight: 5 }
        ]
      }
    }
  };

  // ===== حساب الدرجة المطلوبة في اختبارات القبول (Generic Required Score Engine) =====
  function parseStrictNumber(val) {
    if (val === null || val === undefined) return NaN;
    const str = String(val).trim();
    if (str === "") return NaN;
    if (!/^-?\d+(\.\d+)?$/.test(str)) return NaN;
    const num = Number(str);
    return isFinite(num) ? num : NaN;
  }

  function hayyizCalculateRequiredScore(options) {
    options = options || {};

    let components = [];
    let targetIndex = null;
    let targetMode = options.targetMode || "single"; // "single" | "equal"

    // دعم Wrapper بالتوافق مع الـ API القديم: { highSchoolScore, targetWeighted, highSchoolWeight, qudratWeight, tahsiliWeight, targetType, knownScore }
    if (options.components && Array.isArray(options.components)) {
      components = options.components.map((c) => ({
        name: c.name ? String(c.name).trim() : "",
        score: parseStrictNumber(c.score),
        weight: parseStrictNumber(c.weight),
        maxScore: c.maxScore !== undefined && c.maxScore !== null ? parseStrictNumber(c.maxScore) : 100
      }));
      targetIndex = options.targetIndex !== undefined ? options.targetIndex : null;
      if (options.targetType === "equal" || options.targetMode === "equal") {
        targetMode = "equal";
      }
    } else {
      // تحويل المدخلات القديمة إلى مكونات عامة
      const hsScore = parseStrictNumber(options.highSchoolScore);
      const wHs = parseStrictNumber(options.highSchoolWeight !== undefined ? options.highSchoolWeight : 30);
      const wQ = parseStrictNumber(options.qudratWeight !== undefined ? options.qudratWeight : 30);
      const wT = parseStrictNumber(options.tahsiliWeight !== undefined ? options.tahsiliWeight : 40);
      const kScore = parseStrictNumber(options.knownScore);
      const targetType = options.targetType || "tahsili";

      if (targetType === "equal") {
        targetMode = "equal";
        components = [
          { name: "الثانوية العامة", score: hsScore, weight: wHs, maxScore: 100 },
          { name: "القدرات العامة", score: NaN, weight: wQ, maxScore: 100 },
          { name: "الاختبار التحصيلي", score: NaN, weight: wT, maxScore: 100 }
        ];
      } else if (targetType === "qudrat") {
        targetMode = "single";
        components = [
          { name: "الثانوية العامة", score: hsScore, weight: wHs, maxScore: 100 },
          { name: "القدرات العامة", score: NaN, weight: wQ, maxScore: 100 },
          { name: "الاختبار التحصيلي", score: kScore, weight: wT, maxScore: 100 }
        ];
        targetIndex = 1;
      } else { // "tahsili"
        targetMode = "single";
        components = [
          { name: "الثانوية العامة", score: hsScore, weight: wHs, maxScore: 100 },
          { name: "القدرات العامة", score: kScore, weight: wQ, maxScore: 100 },
          { name: "الاختبار التحصيلي", score: NaN, weight: wT, maxScore: 100 }
        ];
        targetIndex = 2;
      }
    }

    const target = parseStrictNumber(options.targetWeighted);
    if (isNaN(target) || target < 0 || target > 100) {
      return { isValid: false, errorMessage: "يرجى إدخال نسبة موزونة مستهدفة صحيحة بين 0 و 100" };
    }

    if (!components.length) {
      return { isValid: false, errorMessage: "يرجى إضافة مكونات النسبة الموزونة بشكل صحيح." };
    }

    // التحقق من صحة المكونات والأسماء والأوزان والـ maxScore
    const seenNames = new Set();
    let totalWeight = 0;

    for (let i = 0; i < components.length; i++) {
      const c = components[i];
      if (!c.name) {
        return { isValid: false, errorMessage: `يرجى إدخال اسم الاختبار/المكوّن رقم ${i + 1}` };
      }
      const lowerName = c.name.toLowerCase();
      if (seenNames.has(lowerName)) {
        return { isValid: false, errorMessage: `توجد مكونات مكررة بنفس الاسم («${c.name}»). يرجى تحديد أسماء فريدة لكل اختبار.` };
      }
      seenNames.add(lowerName);

      if (isNaN(c.weight) || c.weight < 0) {
        return { isValid: false, errorMessage: `يرجى إدخال وزن صحيح للمكوّن «${c.name}» (أكبر من أو يساوي 0%)` };
      }
      totalWeight += c.weight;

      if (isNaN(c.maxScore) || c.maxScore <= 0) {
        return { isValid: false, errorMessage: `الدرجة العظمى لمكوّن «${c.name}» غير صحيحة، يجب أن تكون رقماً أكبر من 0.` };
      }

      // التحقق من صحة الدرجة المدخلة إذا لم تكن فارغة
      const origComp = (options.components && options.components[i]) || {};
      let rawVal = origComp.score !== undefined ? origComp.score : null;
      if (rawVal === null && !options.components) {
        if (i === 0) rawVal = options.highSchoolScore;
        else if (i === 1 && options.targetType === "tahsili") rawVal = options.knownScore;
        else if (i === 2 && options.targetType === "qudrat") rawVal = options.knownScore;
      }

      if (rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== "") {
        if (isNaN(c.score) || c.score < 0 || c.score > c.maxScore) {
          return { isValid: false, errorMessage: `درجة مكوّن «${c.name}» غير صحيحة، يجب أن تكون رقماً بين 0 و ${c.maxScore}` };
        }
      }
    }

    if (Math.abs(totalWeight - 100) > 0.01) {
      return {
        isValid: false,
        errorMessage: `مجموع أوزان القبول يجب أن يساوي 100% (المجموع الحالي: ${totalWeight.toFixed(2).replace(/\.00$/, '')}%)`
      };
    }

    const steps = [];

    if (targetMode === "equal") {
      // البحث عن القدرات والتحصيلي
      const qIndex = components.findIndex((c) => c.name.includes("القدرات"));
      const tIndex = components.findIndex((c) => c.name.includes("التحصيلي"));

      if (qIndex === -1 || tIndex === -1) {
        return {
          isValid: false,
          errorMessage: "وضع «افتراض نفس الدرجة في القدرات والتحصيلي» يتطلب وجود مكوّني القدرات والتحصيلي ضمن القائمة."
        };
      }

      // التحقق مما إذا كانت هناك مكونات أخرى غير معروفة الدرجة
      const otherUnknowns = components.filter((c, idx) => idx !== qIndex && idx !== tIndex && isNaN(c.score));
      if (otherUnknowns.length > 0) {
        return {
          isValid: false,
          errorMessage: `لا يمكن استخدام وضع الدرجة المتساوية عند وجود اختبارات مخصصة أخرى بدون درجات مثل («${otherUnknowns[0].name}»). أدخل درجة الاختبارات المخصصة أولاً أو اختر حساب درجة اختبار معين.`
        };
      }

      const qComp = components[qIndex];
      const tComp = components[tIndex];
      const targetW = qComp.weight + tComp.weight;

      if (targetW <= 0) {
        return { isValid: false, errorMessage: "مجموع وزني القدرات والتحصيلي يجب أن يكون أكبر من 0% لحساب الدرجة المتساوية." };
      }

      // حساب المساهمات المعروفة من باقي المكونات
      let knownContribSum = 0;
      let stepNo = 1;

      components.forEach((c, idx) => {
        if (idx !== qIndex && idx !== tIndex) {
          if (isNaN(c.score)) return;
          const contrib = c.score * (c.weight / 100) * (100 / c.maxScore);
          knownContribSum += contrib;
          steps.push({
            stepNumber: stepNo++,
            title: `حساب مساهمة ${c.name} (${c.weight}%)`,
            formula: `${c.score.toFixed(2)} × ${c.weight}% = ${contrib.toFixed(2)}%`,
            detail: `تضيف درجتك في ${c.name} مقدار ${contrib.toFixed(2)} نقطة مئوية.`
          });
        }
      });

      const neededPoints = target - knownContribSum;
      const requiredScore = (neededPoints / (targetW / 100));

      steps.push({
        stepNumber: stepNo++,
        title: `حساب النقاط المتبقية لاختباري القدرات والتحصيلي (وزنهما الإجمالي ${targetW}%)`,
        formula: `${target.toFixed(2)} - ${knownContribSum.toFixed(2)} = ${neededPoints.toFixed(2)} نقطة`,
        detail: `مطلوب تحصيل ${neededPoints.toFixed(2)} نقطة مئوية عبر اختباري القدرات والتحصيلي معاً.`
      });

      steps.push({
        stepNumber: stepNo++,
        title: `افتراض درجة متكافئة في اختباري القدرات والتحصيلي`,
        formula: `(${neededPoints.toFixed(2)} ÷ ${targetW}) × 100 = ${requiredScore.toFixed(2)}`,
        detail: `إذا حصلت على نفس الدرجة في اختباري القدرات والتحصيلي، فستحتاج إلى ${requiredScore.toFixed(2)} من 100 في كل منهما للوصول إلى هدفك.`
      });

      // أقصى موزونة ممكنة عبر جميع المكونات غير المعروفة
      let maxPossibleWeighted = knownContribSum;
      components.forEach((c, idx) => {
        if (idx === qIndex || idx === tIndex || isNaN(c.score)) {
          maxPossibleWeighted += c.weight * 1.0;
        }
      });

      let rangeStatus = "valid";
      let isOutOfRange = false;
      let rangeMessage = null;

      if (requiredScore > 100) {
        rangeStatus = "too_high";
        isOutOfRange = true;
        rangeMessage = `الدرجة المطلوبة (${requiredScore.toFixed(2)}) تتجاوز الحد الأقصى (100). الوصول إلى موزونة ${target.toFixed(2)}% غير ممكن بالدرجات الحالية؛ أقصى موزونة يمكن الوصول إليها حتى لو حصلت على 100 كاملة هي ${maxPossibleWeighted.toFixed(2)}%.`;
      } else if (requiredScore < 0) {
        rangeStatus = "too_low";
        isOutOfRange = true;
        rangeMessage = `النسبة الموزونة المستهدفة (${target.toFixed(2)}%) أقل من أو تساوي المساهمة الحالية للمكونات المكتملة (${knownContribSum.toFixed(2)}%). هذا يعني أن هدفك محقق حسابياً قبل احتساب اختباري القدرات والتحصيلي!`;
      }

      return {
        isValid: true,
        targetMode: "equal",
        equalAssumption: true,
        targetTypeName: "القدرات والتحصيلي",
        targetWeighted: target,
        knownContribSum,
        neededWeightedPoints: neededPoints,
        requiredScore,
        maxPossibleWeighted,
        isOutOfRange,
        rangeStatus,
        rangeMessage,
        steps,
        components
      };
    }

    // Single Target Mode
    if (targetIndex === null || targetIndex === undefined || targetIndex < 0 || targetIndex >= components.length) {
      // محاولة البحث التلقائي عن أول عنصر درجاته فارغة
      const emptyIdx = components.findIndex((c) => isNaN(c.score));
      if (emptyIdx !== -1) {
        targetIndex = emptyIdx;
      } else {
        return { isValid: false, errorMessage: "يرجى تحديد الاختبار المطلوب حساب درجته بشكل صحيح." };
      }
    }

    const targetComp = components[targetIndex];
    if (targetComp.weight <= 0) {
      return { isValid: false, errorMessage: `وزن مكوّن «${targetComp.name}» يجب أن يكون أكبر من 0% للحساب.` };
    }

    if (!isNaN(targetComp.score)) {
      return { isValid: false, errorMessage: `المكوّن المراد حساب درجته («${targetComp.name}») يجب ألا تكون له درجة مدخلة بالفعل.` };
    }

    let knownContribSum = 0;
    let stepNo = 1;

    components.forEach((c, idx) => {
      if (idx !== targetIndex && !isNaN(c.score)) {
        const contrib = c.score * (c.weight / 100) * (100 / c.maxScore);
        knownContribSum += contrib;
        steps.push({
          stepNumber: stepNo++,
          title: `حساب مساهمة ${c.name} (${c.weight}%)`,
          formula: `${c.score.toFixed(2)} × ${c.weight}% = ${contrib.toFixed(2)}%`,
          detail: `تساهم درجتك في ${c.name} بـ ${contrib.toFixed(2)} نقطة من النسبة الموزونة، بينما النسبة المستهدفة هي ${target.toFixed(2)}%.`
        });
      }
    });

    const neededPoints = target - knownContribSum;
    const targetW = targetComp.weight;
    const requiredScore = (neededPoints / (targetW / 100)) * (targetComp.maxScore / 100);

    steps.push({
      stepNumber: stepNo++,
      title: `حساب النقاط المتبقية المطلوبة للوصول إلى الموزونة (${target.toFixed(2)}%)`,
      formula: `${target.toFixed(2)} - ${knownContribSum.toFixed(2)} = ${neededPoints.toFixed(2)} نقطة`,
      detail: `إجمالي الموزونة المحققة حتى الآن: ${knownContribSum.toFixed(2)}%. متبقي لك ${neededPoints.toFixed(2)} نقطة مئوية.`
    });

    steps.push({
      stepNumber: stepNo++,
      title: `حساب الدرجة المطلوبة في ${targetComp.name} (${targetW}%)`,
      formula: targetComp.maxScore === 100
        ? `(${neededPoints.toFixed(2)} ÷ ${targetW}) × 100 = ${requiredScore.toFixed(2)}`
        : `(${neededPoints.toFixed(2)} ÷ ${targetW}) × ${targetComp.maxScore} = ${requiredScore.toFixed(2)}`,
      detail: `الدرجة المطلوبة في اختبار ${targetComp.name} لتوفير النقاط المتبقية هي ${requiredScore.toFixed(2)} من ${targetComp.maxScore}.`
    });

    // أقصى موزونة ممكنة إذا حصلت جميع المكونات غير المعروفة أو المطلوبة على أقصى درجة
    let maxPossibleWeighted = knownContribSum;
    components.forEach((c, idx) => {
      if (idx === targetIndex || isNaN(c.score)) {
        maxPossibleWeighted += c.weight * (c.maxScore / 100);
      }
    });

    let rangeStatus = "valid";
    let isOutOfRange = false;
    let rangeMessage = null;

    if (requiredScore > targetComp.maxScore) {
      rangeStatus = "too_high";
      isOutOfRange = true;
      rangeMessage = `الدرجة المطلوبة (${requiredScore.toFixed(2)}) تتجاوز الحد الأقصى (${targetComp.maxScore}). الوصول إلى موزونة ${target.toFixed(2)}% غير ممكن بالدرجات الحالية؛ أقصى موزونة يمكن الوصول إليها حتى لو حصلت على ${targetComp.maxScore} كاملة هي ${maxPossibleWeighted.toFixed(2)}%.`;
    } else if (requiredScore < 0) {
      rangeStatus = "too_low";
      isOutOfRange = true;
      rangeMessage = `مجموع المساهمات الحالية للمكونات الأخرى (${knownContribSum.toFixed(2)}%) يتجاوز أو يساوي النسبة المستهدفة (${target.toFixed(2)}%). هذا يعني أن هدفك محقق بالفعل دون الحاجة لدرجة إضافية!`;
    }

    // خيارات للتوافق مع العرض القديم
    const hsComp = components.find((c) => c.name.includes("الثانوية"));
    const qComp = components.find((c) => c.name.includes("القدرات"));
    const tComp = components.find((c) => c.name.includes("التحصيلي"));

    return {
      isValid: true,
      targetMode: "single",
      equalAssumption: false,
      targetIndex,
      targetTypeName: targetComp.name,
      targetWeighted: target,
      highSchoolScore: hsComp && !isNaN(hsComp.score) ? hsComp.score : null,
      highSchoolWeight: hsComp ? hsComp.weight : 0,
      qudratWeight: qComp ? qComp.weight : 0,
      tahsiliWeight: tComp ? tComp.weight : 0,
      hsContrib: hsComp && !isNaN(hsComp.score) ? hsComp.score * (hsComp.weight / 100) : 0,
      knownContrib: knownContribSum - (hsComp && !isNaN(hsComp.score) ? hsComp.score * (hsComp.weight / 100) : 0),
      neededWeightedPoints: neededPoints,
      requiredScore,
      maxPossibleWeighted,
      isOutOfRange,
      rangeStatus,
      rangeMessage,
      steps,
      components
    };
  }

  // ===== تشغيل صفحة حاسبة الدرجة المطلوبة =====
  function initRequiredScorePage() {
    const container = document.getElementById("req-components-container");
    const addBtn = document.getElementById("req-add-component-btn");
    const totalWeightsEl = document.getElementById("req-weights-total");
    const targetSelect = document.getElementById("req-target-component-select");
    const targetInput = document.getElementById("req-target-weighted");

    const calculateBtn = document.getElementById("req-calculate-btn");
    const resetBtn = document.getElementById("req-reset-btn");
    const resultBox = document.getElementById("req-result-box");

    if (!calculateBtn) return;

    let defaultComponents = [
      { id: 1, name: "الثانوية العامة", score: "", weight: 30, maxScore: 100 },
      { id: 2, name: "القدرات العامة", score: "", weight: 30, maxScore: 100 },
      { id: 3, name: "الاختبار التحصيلي", score: "", weight: 40, maxScore: 100 }
    ];
    let components = JSON.parse(JSON.stringify(defaultComponents));
    let nextCompId = 4;

    function renderComponentsUI() {
      if (!container) return;
      container.replaceChildren();

      const selectedTargetValue = targetSelect ? targetSelect.value : "";

      components.forEach((comp, idx) => {
        const row = document.createElement("div");
        row.className = "req-component-row";
        row.dataset.id = String(comp.id);
        row.style.cssText = "display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; background: var(--bg-card); border: 1px solid var(--border); border-radius: 10px; padding: 0.75rem;";

        // الاسم
        const nameField = document.createElement("div");
        nameField.style.cssText = "flex: 2; min-width: 140px;";
        const nameInp = document.createElement("input");
        nameInp.type = "text";
        nameInp.className = "comp-name";
        nameInp.value = comp.name;
        nameInp.placeholder = "اسم الاختبار/المكون";
        nameInp.style.cssText = "width: 100%; padding: 0.5rem 0.65rem; border: 1px solid var(--border); border-radius: 8px; font-size: 0.92rem; background: var(--bg); color: var(--text);";
        nameField.appendChild(nameInp);

        // الدرجة
        const scoreField = document.createElement("div");
        scoreField.style.cssText = "flex: 1.5; min-width: 110px;";
        const scoreInp = document.createElement("input");
        scoreInp.type = "number";
        scoreInp.className = "comp-score";
        scoreInp.min = "0";
        scoreInp.max = String(comp.maxScore || 100);
        scoreInp.step = "0.01";
        scoreInp.value = comp.score;
        scoreInp.placeholder = "الدرجة / 100";
        scoreInp.style.cssText = "width: 100%; padding: 0.5rem 0.65rem; border: 1px solid var(--border); border-radius: 8px; font-size: 0.92rem; background: var(--bg); color: var(--text);";
        scoreField.appendChild(scoreInp);

        // الوزن
        const weightField = document.createElement("div");
        weightField.style.cssText = "flex: 1; min-width: 90px; display: flex; align-items: center; gap: 0.25rem;";
        const weightInp = document.createElement("input");
        weightInp.type = "number";
        weightInp.className = "comp-weight";
        weightInp.min = "0";
        weightInp.max = "100";
        weightInp.step = "1";
        weightInp.value = comp.weight;
        weightInp.placeholder = "الوزن";
        weightInp.style.cssText = "width: 100%; padding: 0.5rem 0.65rem; border: 1px solid var(--border); border-radius: 8px; font-size: 0.92rem; background: var(--bg); color: var(--text);";
        const weightSpan = document.createElement("span");
        weightSpan.textContent = "%";
        weightSpan.style.cssText = "font-size: 0.9rem; font-weight: 700; color: var(--text-muted);";
        weightField.appendChild(weightInp);
        weightField.appendChild(weightSpan);

        // زر الحذف
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "remove-btn comp-delete-btn";
        deleteBtn.title = "حذف الاختبار";
        deleteBtn.style.cssText = "background: none; border: none; color: var(--danger); cursor: pointer; padding: 0.5rem; font-size: 1rem;";
        const icon = document.createElement("i");
        icon.className = "fa-solid fa-trash-can";
        deleteBtn.appendChild(icon);

        row.appendChild(nameField);
        row.appendChild(scoreField);
        row.appendChild(weightField);
        row.appendChild(deleteBtn);

        container.appendChild(row);

        // الأحداث
        nameInp.addEventListener("input", (e) => {
          comp.name = e.target.value;
          updateTargetSelectOptions();
        });
        scoreInp.addEventListener("input", (e) => {
          comp.score = e.target.value;
        });
        weightInp.addEventListener("input", (e) => {
          comp.weight = parseFloat(e.target.value) || 0;
          updateTotalWeights();
        });
        deleteBtn.addEventListener("click", () => {
          if (components.length <= 1) {
            alert("يجب الإبقاء على مكوّن واحد على الأقل.");
            return;
          }
          components.splice(idx, 1);
          renderComponentsUI();
          updateTotalWeights();
          updateTargetSelectOptions();
        });
      });

      updateTotalWeights();
      updateTargetSelectOptions(selectedTargetValue);
    }

    function updateTotalWeights() {
      if (!totalWeightsEl) return;
      const sum = components.reduce((acc, c) => acc + (parseFloat(c.weight) || 0), 0);
      totalWeightsEl.textContent = `المجموع: ${sum.toFixed(0)}%`;
      if (Math.abs(sum - 100) < 0.01) {
        totalWeightsEl.style.borderColor = "var(--success)";
        totalWeightsEl.style.color = "var(--success)";
      } else {
        totalWeightsEl.style.borderColor = "var(--danger)";
        totalWeightsEl.style.color = "var(--danger)";
      }
    }

    function updateTargetSelectOptions(preferredValue) {
      if (!targetSelect) return;
      const currentVal = preferredValue !== undefined ? preferredValue : targetSelect.value;
      targetSelect.replaceChildren();

      // خيار لكل مكوّن
      components.forEach((comp, idx) => {
        const opt = document.createElement("option");
        opt.value = `comp_${idx}`;
        opt.textContent = `الدرجة المطلوبة في ${comp.name}`;
        targetSelect.appendChild(opt);
      });

      // خيار Equal Mode إذا وجد اختباري القدرات والتحصيلي
      const hasQudrat = components.some((c) => c.name.includes("القدرات"));
      const hasTahsili = components.some((c) => c.name.includes("التحصيلي"));

      if (hasQudrat && hasTahsili) {
        const optEqual = document.createElement("option");
        optEqual.value = "equal";
        optEqual.textContent = "افتراض نفس الدرجة في القدرات والتحصيلي";
        targetSelect.appendChild(optEqual);
      }

      const optsArray = Array.from(targetSelect.options || targetSelect.children || []);
      if (currentVal && optsArray.some((o) => o.value === currentVal)) {
        targetSelect.value = currentVal;
      } else {
        // الافتراضي: اختيار التحصيلي إن وجد، أو آخر عنصر
        const tIdx = components.findIndex((c) => c.name.includes("التحصيلي"));
        if (tIdx !== -1) {
          targetSelect.value = `comp_${tIdx}`;
        } else if (components.length > 0) {
          targetSelect.value = `comp_${components.length - 1}`;
        }
      }

      syncInputsStateWithTarget();
    }

    function syncInputsStateWithTarget() {
      if (!targetSelect || !container) return;
      const val = targetSelect.value;
      const rows = container.querySelectorAll(".req-component-row");

      rows.forEach((row, idx) => {
        const scoreInp = row.querySelector(".comp-score");
        if (!scoreInp) return;

        if (val === "equal") {
          const name = components[idx] ? components[idx].name : "";
          if (name.includes("القدرات") || name.includes("التحصيلي")) {
            scoreInp.disabled = true;
            scoreInp.placeholder = "افتراض متساوي";
            scoreInp.value = "";
          } else {
            scoreInp.disabled = false;
            scoreInp.placeholder = "الدرجة / 100";
            if (components[idx]) scoreInp.value = components[idx].score;
          }
        } else if (val === `comp_${idx}`) {
          scoreInp.disabled = true;
          scoreInp.placeholder = "الدرجة المطلوبة (تُحسب تلقائياً)";
          scoreInp.value = "";
        } else {
          scoreInp.disabled = false;
          scoreInp.placeholder = "الدرجة / 100";
          if (components[idx]) scoreInp.value = components[idx].score;
        }
      });
    }

    if (targetSelect) {
      targetSelect.addEventListener("change", syncInputsStateWithTarget);
    }

    if (addBtn) {
      addBtn.addEventListener("click", () => {
        components.push({
          id: nextCompId++,
          name: components.length === 3 ? "STEP" : `اختبار قبول مخصص ${components.length + 1}`,
          score: "",
          weight: 0,
          maxScore: 100
        });
        renderComponentsUI();
      });
    }

    function calculateRequired() {
      const selectedTarget = targetSelect ? targetSelect.value : "";
      let targetIdx = null;
      let targetMode = "single";

      if (selectedTarget === "equal") {
        targetMode = "equal";
      } else if (selectedTarget.startsWith("comp_")) {
        targetIdx = parseInt(selectedTarget.replace("comp_", ""), 10);
      }

      const res = hayyizCalculateRequiredScore({
        components: components,
        targetWeighted: targetInput ? targetInput.value : "",
        targetIndex: targetIdx,
        targetMode: targetMode
      });

      if (!res.isValid) {
        alert(res.errorMessage);
        return;
      }

      renderRequiredResult(resultBox, res);
    }

    function renderRequiredResult(box, res) {
      if (!box) return;
      box.replaceChildren();
      box.classList.remove("hidden");

      const scoreCard = document.createElement("div");
      scoreCard.className = "gpa-result";
      scoreCard.style.cssText = "margin-top:0; padding:1.25rem;";

      const scoreVal = document.createElement("div");
      scoreVal.className = "gpa-score";

      if (res.rangeStatus === "too_high") {
        scoreVal.style.color = "var(--danger)";
        scoreVal.textContent = res.requiredScore.toFixed(2);
      } else if (res.rangeStatus === "too_low") {
        scoreVal.style.color = "var(--success)";
        scoreVal.textContent = "الهدف متحقق بالفعل";
        scoreVal.style.fontSize = "1.8rem";
      } else {
        scoreVal.style.color = "var(--primary)";
        scoreVal.textContent = res.requiredScore.toFixed(2);
      }

      const scoreLabel = document.createElement("div");
      scoreLabel.className = "gpa-label";
      if (res.rangeStatus === "too_low") {
        scoreLabel.textContent = "لا تحتاج إلى درجة إضافية للوصول إلى هذا الهدف";
      } else {
        scoreLabel.textContent = res.equalAssumption
          ? `الدرجة المطلوبة في كل من اختباري القدرات والتحصيلي من 100`
          : `الدرجة المطلوبة في اختبار ${res.targetTypeName} من 100`;
      }

      scoreCard.appendChild(scoreVal);
      scoreCard.appendChild(scoreLabel);

      if (res.equalAssumption) {
        const equalNote = document.createElement("div");
        equalNote.style.cssText = "margin-top: 0.5rem; font-size: 0.9rem; color: var(--primary); font-weight: 600;";
        equalNote.textContent = "هذه النتيجة تفترض حصولك على الدرجة نفسها في القدرات والتحصيلي.";
        scoreCard.appendChild(equalNote);
      }

      if (res.isOutOfRange && res.rangeMessage) {
        const warnBox = document.createElement("div");
        warnBox.className = res.rangeStatus === "too_high" ? "dash-alert warn" : "dash-alert ok";
        warnBox.style.cssText = "margin-top:1rem; text-align:right; font-size:0.95rem; line-height:1.7; padding:0.85rem 1rem; border-radius:10px;";
        warnBox.innerHTML = `<strong><i class="${res.rangeStatus === 'too_high' ? 'fa-solid fa-triangle-exclamation' : 'fa-solid fa-circle-check'}" aria-hidden="true"></i> تنبيه التحقق من النتيجة:</strong><br>${escapeHtml(res.rangeMessage)}`;
        scoreCard.appendChild(warnBox);
      }

      const shareValue = res.rangeStatus === "too_low"
        ? "الهدف متحقق بالفعل"
        : res.rangeStatus === "too_high"
          ? `أقصى موزونة ممكنة: ${res.maxPossibleWeighted.toFixed(2)}%`
          : res.requiredScore.toFixed(2);
      const shareLabel = res.rangeStatus === "too_low"
        ? `نتيجة القبول للموزونة المستهدفة (${res.targetWeighted}%)`
        : res.rangeStatus === "too_high"
          ? "حاسبة الدرجة المطلوبة"
          : res.equalAssumption
            ? "الدرجة المطلوبة في كل من اختباري القدرات والتحصيلي"
            : `الدرجة المطلوبة في ${res.targetTypeName}`;
      ensureShareButtons(scoreCard, shareValue, shareLabel, {
        imageSubtitle: "نتيجتي في حساب الدرجة المطلوبة",
        resultLabel: res.rangeStatus === "too_low"
          ? "حالة الهدف"
          : res.rangeStatus === "too_high"
            ? "أقصى موزونة ممكنة"
            : "الدرجة المطلوبة",
        resultValue: shareValue,
        stageLabel: `الموزونة المستهدفة: ${res.targetWeighted}%`,
        detailsTitle: "درجات وأوزان مكونات القبول",
        summaryRows: res.components.map((component, index) => ({
          label: component.name,
          value: index === res.targetIndex
            ? (res.rangeStatus === "too_low" ? "لا تحتاج درجة إضافية" : res.requiredScore.toFixed(2))
            : (Number.isFinite(component.score) ? component.score.toFixed(2) : "لم تُدخل"),
          meta: `الوزن ${component.weight}% · الحد الأعلى ${component.maxScore}`
        }))
      });
      box.appendChild(scoreCard);

      // قسم الخطوات والمعادلة
      const stepsSection = document.createElement("div");
      stepsSection.style.cssText = "margin-top:1.25rem; background:var(--bg); border:1px solid var(--border); border-radius:12px; padding:1.1rem 1.25rem; text-align:right;";

      const stepsTitle = document.createElement("h3");
      stepsTitle.style.cssText = "font-size:1.05rem; margin:0 0 0.85rem; color:var(--text); font-weight:700;";
      stepsTitle.innerHTML = '<i class="fa-solid fa-list-ol" style="color:var(--primary);" aria-hidden="true"></i> خطوات الحساب والمعادلة المستخدمة';
      stepsSection.appendChild(stepsTitle);

      const stepsList = document.createElement("div");
      stepsList.style.cssText = "display:flex; flex-direction:column; gap:0.75rem;";

      res.steps.forEach((st) => {
        const item = document.createElement("div");
        item.style.cssText = "background:var(--bg-card); border:1px solid var(--border); border-radius:8px; padding:0.75rem 0.9rem;";

        const titleEl = document.createElement("div");
        titleEl.style.cssText = "font-weight:700; font-size:0.95rem; color:var(--text); margin-bottom:0.25rem;";
        titleEl.textContent = `الخطوة ${st.stepNumber}: ${st.title}`;

        const formulaEl = document.createElement("div");
        formulaEl.style.cssText = "font-family:monospace; direction:ltr; text-align:left; background:var(--bg); padding:0.35rem 0.65rem; border-radius:6px; font-size:0.9rem; margin:0.35rem 0; color:var(--primary); font-weight:600;";
        formulaEl.textContent = st.formula;

        const detailEl = document.createElement("div");
        detailEl.style.cssText = "font-size:0.88rem; color:var(--text-muted);";
        detailEl.textContent = st.detail;

        item.appendChild(titleEl);
        item.appendChild(formulaEl);
        item.appendChild(detailEl);
        stepsList.appendChild(item);
      });

      stepsSection.appendChild(stepsList);
      box.appendChild(stepsSection);

      // تنبيه اختلاف الأوزان حسب الجامعة
      const disclaimer = document.createElement("div");
      disclaimer.style.cssText = "margin-top:1rem; background:color-mix(in srgb, var(--primary) 8%, var(--bg)); border:1px solid var(--border); border-radius:10px; padding:0.85rem 1rem; font-size:0.9rem; line-height:1.7; color:var(--text-muted); text-align:right;";
      disclaimer.innerHTML = '<strong><i class="fa-solid fa-circle-info" style="color:var(--primary);" aria-hidden="true"></i> ملاحظة هامة حول أوزان القبول الجامعي:</strong><br>تختلف أوزان المفاضلة لاختبارات القبول من جامعة لأخرى ومن تخصص لآخر. تأكد دائماً من الأوزان المعتمدة في بوابة القبول الرسمية لجامعتك وقُم بتعديل مكونات وأوزان القبول في الحاسبة وفقاً لها.';
      box.appendChild(disclaimer);

      box.scrollIntoView({ behavior: "smooth" });
    }

    function resetRequired() {
      components = JSON.parse(JSON.stringify(defaultComponents));
      if (targetInput) targetInput.value = "";
      if (resultBox) {
        resultBox.replaceChildren();
        if (resultBox.classList) resultBox.classList.add("hidden");
      }
      renderComponentsUI();
    }

    if (calculateBtn) calculateBtn.addEventListener("click", calculateRequired);
    if (resetBtn) resetBtn.addEventListener("click", resetRequired);

    renderComponentsUI();
  }

  // تهيئة المحرك بالاعتماد على الصفحة أو المكون النشط
  function initEngine() {
    const calcCard = document.querySelector(".card[data-calc-page]");
    if (!calcCard) return;

    const pageType = calcCard.getAttribute('data-calc-page'); // first-intermediate, second-secondary, cumulative, weighted, required-score ...

    if (pageType === "cumulative") {
      initCumulativePage();
    } else if (pageType === "weighted") {
      initWeightedPage();
    } else if (pageType === "required-score") {
      initRequiredScorePage();
    } else {
      initSubjectPage(calcCard);
    }
  }

  // ===== تشغيل صفحة المواد التخصصية =====
  function initSubjectPage(card) {
    const stage = card.dataset.stage; // middle | secondary
    const defaultYear = card.dataset.year || "1";

    const termSelect = document.getElementById("term-select");
    const trackSelect = document.getElementById("track-select");
    const subjectsContainer = document.getElementById("subjects-container");
    const calculateBtn = document.getElementById("calculate-btn");
    const resetBtn = document.getElementById("reset-gpa-btn");
    const resultBox = document.getElementById("gpa-result");
    const scoreEl = document.getElementById("gpa-score");

    function getSubjects() {
      const term = termSelect ? termSelect.value : "1";

      if (stage === "middle") {
        return (MIDDLE_SUBJECTS[defaultYear] && MIDDLE_SUBJECTS[defaultYear][term]) || [];
      }

      // secondary
      if (defaultYear === "1") {
        return (SECONDARY_SUBJECTS["1"] && SECONDARY_SUBJECTS["1"][term]) || [];
      }

      const track = trackSelect ? trackSelect.value : "general";
      return (SECONDARY_SUBJECTS[defaultYear] &&
              SECONDARY_SUBJECTS[defaultYear][track] &&
              SECONDARY_SUBJECTS[defaultYear][track][term]) || [];
    }

    function renderSubjects() {
      const subjects = getSubjects();
      if (!subjects.length) {
        subjectsContainer.innerHTML = '<p class="section-desc">لا توجد مواد لهذا الاختيار حاليًا.</p>';
        resultBox.classList.add("hidden");
        return;
      }

      subjectsContainer.innerHTML = subjects.map((s, i) => `
        <div class="subject-row">
          <label for="grade-${i}">${s.name} <span class="weight-tag">وزن ${s.weight}</span></label>
          <input type="number" id="grade-${i}" class="grade-input" min="0" max="100" step="0.01" placeholder="الدرجة من 100" data-weight="${s.weight}">
        </div>
      `).join("");

      resultBox.classList.add("hidden");
    }

    function calculate() {
      const inputs = subjectsContainer.querySelectorAll(".grade-input");
      const subjectsMeta = getSubjects();
      const list = [];
      inputs.forEach((input, i) => {
        const meta = subjectsMeta[i] || {};
        const weight = parseFloat(input.dataset.weight);
        const val = parseFloat(input.value);
        list.push({
          name: meta.name || ("مادة " + (i + 1)),
          weight: weight,
          grade: !isNaN(val) && val >= 0 && val <= 100 ? val : null,
          realGrade: val
        });
      });

      const filled = list.filter((s) => s.grade !== null).length;
      if (!filled) {
        alert("أدخل درجة واحدة على الأقل");
        return;
      }

      let gpa = null;
      if (typeof hayyizComputeWeightedGpa === "function") {
        gpa = hayyizComputeWeightedGpa(list.filter((s) => s.grade !== null));
      } else {
        let totalWeighted = 0, totalWeight = 0;
        list.forEach((s) => {
          if (s.grade !== null && !isNaN(s.weight)) {
            totalWeighted += s.grade * s.weight;
            totalWeight += s.weight;
          }
        });
        gpa = totalWeight ? totalWeighted / totalWeight : null;
      }

      if (gpa === null) {
        alert("أدخل درجة واحدة على الأقل");
        return;
      }

      // حفظ snapshot بالبيانات الحقيقية
      const snapshot = {
        stage: stage,
        year: defaultYear,
        term: termSelect ? termSelect.value : "1",
        track: trackSelect ? trackSelect.value : null,
        subjects: list.filter((s) => s.grade !== null),
        gpa: gpa
      };
      if (typeof hayyizSaveGpaSnapshot === "function") {
        hayyizSaveGpaSnapshot(snapshot);
      }

      scoreEl.textContent = gpa.toFixed(2);
      resultBox.classList.remove("hidden");
      let plannerLink = resultBox.querySelector(".gpa-study-planner-link");
      if (!plannerLink) {
        plannerLink = document.createElement("a");
        plannerLink.className = "gpa-study-planner-link";
        plannerLink.href = "study-planner.html";
        plannerLink.textContent = "تريد رفع معدلك؟ رتّب مذاكرتك";
        resultBox.appendChild(plannerLink);
      }
      ensureShareButtons(resultBox, gpa.toFixed(2), "المعدل الموزون", {
        ...snapshot,
        stageLabel: card.dataset.stageLabel || "",
        termLabel: termSelect && termSelect.selectedOptions[0] ? termSelect.selectedOptions[0].textContent.trim() : "",
        trackLabel: trackSelect && trackSelect.selectedOptions[0] ? trackSelect.selectedOptions[0].textContent.trim() : ""
      });
      renderGoalAndWhatIf(list, gpa, card);
    }

    function resetAll() {
      subjectsContainer.querySelectorAll(".grade-input").forEach((i) => (i.value = ""));
      resultBox.classList.add("hidden");
      scoreEl.textContent = "0.00";
      removeShareButtons(resultBox);
      const panel = document.getElementById("hayyiz-gpa-planning");
      if (panel) panel.style.display = "none";
    }

    if (termSelect) termSelect.addEventListener("change", renderSubjects);
    if (trackSelect) trackSelect.addEventListener("change", renderSubjects);
    if (calculateBtn) calculateBtn.addEventListener("click", calculate);
    if (resetBtn) resetBtn.addEventListener("click", resetAll);

    renderSubjects();
  }

  // ===== تشغيل صفحة التراكمي =====
  function initCumulativePage() {
    const cumY1 = document.getElementById("cum-y1");
    const cumY2 = document.getElementById("cum-y2");
    const cumY3 = document.getElementById("cum-y3");
    const cumProgress = document.getElementById("cum-progress");
    const cumResult = document.getElementById("cum-result");
    const cumScore = document.getElementById("cum-score");
    const cumCalculateBtn = document.getElementById("cum-calculate-btn");
    const cumResetBtn = document.getElementById("cum-reset-btn");

    function updateCumProgress() {
      let filled = 0;
      [cumY1, cumY2, cumY3].forEach((inp) => {
        if (!inp) return;
        const v = parseFloat(inp.value);
        if (!isNaN(v) && v >= 0 && v <= 100) filled++;
      });
      if (cumProgress) {
        cumProgress.textContent = filled + " من 3 صفوف" + (filled === 3 ? " — 100%" : "");
      }
    }

    function calculateCumulative() {
      const y1 = parseFloat(cumY1.value);
      const y2 = parseFloat(cumY2.value);
      const y3 = parseFloat(cumY3.value);

      let filled = 0;
      [y1, y2, y3].forEach((v) => {
        if (!isNaN(v) && v >= 0 && v <= 100) filled++;
      });

      if (filled < 3) {
        alert("يرجى إدخال معدلات السنوات الثلاث (أول وثاني وثالث ثانوي)");
        return;
      }

      if ([y1, y2, y3].some((v) => isNaN(v) || v < 0 || v > 100)) {
        alert("تأكد أن جميع المعدلات بين 0 و 100");
        return;
      }

      const cumulative = y1 * 0.20 + y2 * 0.40 + y3 * 0.40;
      cumScore.textContent = cumulative.toFixed(2);
      cumResult.classList.remove("hidden");
      ensureShareButtons(cumResult, cumulative.toFixed(2), "المعدل التراكمي", {
        imageSubtitle: "نتيجتي في المعدل التراكمي",
        resultLabel: "المعدل التراكمي للثانوية",
        resultValue: cumulative.toFixed(2),
        stageLabel: "المعدل التراكمي للمرحلة الثانوية",
        weightSuffix: "%",
        subjects: [
          { name: "أول ثانوي", grade: y1, weight: 20 },
          { name: "ثاني ثانوي", grade: y2, weight: 40 },
          { name: "ثالث ثانوي", grade: y3, weight: 40 }
        ]
      });
    }

    function resetCumulative() {
      if (cumY1) cumY1.value = "";
      if (cumY2) cumY2.value = "";
      if (cumY3) cumY3.value = "";
      if (cumResult) cumResult.classList.add("hidden");
      if (cumScore) cumScore.textContent = "0.00";
      removeShareButtons(cumResult);
      updateCumProgress();
    }

    if (cumCalculateBtn) cumCalculateBtn.addEventListener("click", calculateCumulative);
    if (cumResetBtn) cumResetBtn.addEventListener("click", resetCumulative);
    [cumY1, cumY2, cumY3].forEach((inp) => {
      if (inp) inp.addEventListener("input", updateCumProgress);
    });

    updateCumProgress();
  }

  // ===== تشغيل صفحة النسبة الموزونة =====
  function initWeightedPage() {
    const weightedRowsEl = document.getElementById("weighted-rows");
    const weightedAddBtn = document.getElementById("weighted-add-btn");
    const weightedRemainingEl = document.getElementById("weighted-remaining");
    const weightedLeftEl = document.getElementById("weighted-left");
    const weightedResult = document.getElementById("weighted-result");
    const weightedScore = document.getElementById("weighted-score");
    const weightedCalculateBtn = document.getElementById("weighted-calculate-btn");
    const weightedResetBtn = document.getElementById("weighted-reset-btn");

    let weightedItems = [
      { id: 1, name: "الثانوية العامة", percent: 40, score: "" },
      { id: 2, name: "القدرات العامة", percent: 30, score: "" },
      { id: 3, name: "الاختبار التحصيلي", percent: 30, score: "" }
    ];
    let nextWeightedId = 4;

    function totalWeightedPercent() {
      return weightedItems.reduce((sum, item) => sum + parseStrictNumber(item.percent), 0);
    }

    function invalidateWeightedResult() {
      weightedResult.classList.add("hidden");
      weightedScore.textContent = "0.00";
      removeShareButtons(weightedResult);
    }

    function updateWeightedRemaining() {
      if (!weightedRemainingEl || !weightedLeftEl) return;
      const total = totalWeightedPercent();
      const left = Math.max(0, 100 - total);
      weightedRemainingEl.classList.remove("warn", "ok");
      if (!Number.isFinite(total) || weightedItems.some(item => parseStrictNumber(item.percent) < 0)) {
        weightedRemainingEl.classList.add("warn");
        weightedRemainingEl.textContent = "أدخل وزنًا صحيحًا لكل اختبار بين 0 و100%.";
      } else if (total > 100.000001) {
        weightedRemainingEl.classList.add("warn");
        weightedRemainingEl.innerHTML = "تجاوزت 100% — مجموع النسب حالياً <strong>" + total.toFixed(2).replace(/\.?0+$/, '') + "%</strong>";
      } else if (Math.abs(total - 100) <= 0.000001) {
        weightedRemainingEl.classList.add("ok");
        weightedRemainingEl.innerHTML = "ممتاز — مجموع النسب <strong>100%</strong>";
      } else {
        weightedRemainingEl.innerHTML = "لا يمكن تجاوز 100% — النسبة المتبقية <strong id=\"weighted-left\">" + left.toFixed(2).replace(/\.?0+$/, '') + "%</strong>";
      }
    }

    function renderWeightedRows() {
      if (!weightedRowsEl) return;
      weightedRowsEl.replaceChildren();

      weightedItems.forEach((item) => {
        const row = document.createElement("div");
        row.className = "weighted-row";
        row.dataset.id = String(item.id);

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.className = "w-name";
        nameInput.value = item.name;
        nameInput.placeholder = "اسم الاختبار";
        nameInput.setAttribute('aria-label', 'اسم الاختبار ' + item.id);

        const pctWrap = document.createElement("div");
        pctWrap.className = "pct-wrap";
        const pctInput = document.createElement("input");
        pctInput.type = "number";
        pctInput.className = "w-percent";
        pctInput.min = "0";
        pctInput.max = "100";
        pctInput.step = "0.01";
        pctInput.value = item.percent;
        pctInput.placeholder = "0";
        pctInput.setAttribute('aria-label', 'وزن ' + item.name + ' بالنسبة المئوية');
        const pctSpan = document.createElement("span");
        pctSpan.textContent = "%";
        pctWrap.appendChild(pctInput);
        pctWrap.appendChild(pctSpan);

        const scoreWrap = document.createElement("div");
        scoreWrap.className = "score-wrap";
        const scoreInput = document.createElement("input");
        scoreInput.type = "number";
        scoreInput.className = "w-score";
        scoreInput.min = "0";
        scoreInput.max = "100";
        scoreInput.step = "0.01";
        scoreInput.value = item.score;
        scoreInput.placeholder = "الدرجة";
        scoreInput.setAttribute('aria-label', 'درجة ' + item.name + ' من 100');
        const scoreSpan = document.createElement("span");
        scoreSpan.textContent = "/100";
        scoreWrap.appendChild(scoreInput);
        scoreWrap.appendChild(scoreSpan);

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "remove-btn";
        removeBtn.title = "حذف";
        removeBtn.setAttribute('aria-label', 'حذف ' + item.name);
        removeBtn.dataset.id = String(item.id);
        const icon = document.createElement("i");
        icon.className = "fa-solid fa-xmark";
        removeBtn.appendChild(icon);

        row.appendChild(nameInput);
        row.appendChild(pctWrap);
        row.appendChild(scoreWrap);
        row.appendChild(removeBtn);

        weightedRowsEl.appendChild(row);
      });

      weightedRowsEl.querySelectorAll(".w-name").forEach((inp) => {
        inp.addEventListener("input", (e) => {
          const id = parseInt(e.target.closest(".weighted-row").dataset.id, 10);
          const item = weightedItems.find((x) => x.id === id);
          if (item) item.name = e.target.value;
          const row = e.target.closest('.weighted-row');
          row.querySelector('.w-percent')?.setAttribute('aria-label', 'وزن ' + e.target.value + ' بالنسبة المئوية');
          row.querySelector('.w-score')?.setAttribute('aria-label', 'درجة ' + e.target.value + ' من 100');
          row.querySelector('.remove-btn')?.setAttribute('aria-label', 'حذف ' + e.target.value);
          invalidateWeightedResult();
        });
      });
      weightedRowsEl.querySelectorAll(".w-percent").forEach((inp) => {
        inp.addEventListener("input", (e) => {
          const id = parseInt(e.target.closest(".weighted-row").dataset.id, 10);
          const item = weightedItems.find((x) => x.id === id);
          if (item) item.percent = e.target.value;
          invalidateWeightedResult();
          updateWeightedRemaining();
        });
      });
      weightedRowsEl.querySelectorAll(".w-score").forEach((inp) => {
        inp.addEventListener("input", (e) => {
          const id = parseInt(e.target.closest(".weighted-row").dataset.id, 10);
          const item = weightedItems.find((x) => x.id === id);
          if (item) item.score = e.target.value;
          invalidateWeightedResult();
        });
      });
      weightedRowsEl.querySelectorAll(".remove-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = parseInt(btn.dataset.id, 10);
          if (weightedItems.length <= 1) {
            alert("يجب الإبقاء على اختبار واحد على الأقل");
            return;
          }
          weightedItems = weightedItems.filter((x) => x.id !== id);
          invalidateWeightedResult();
          renderWeightedRows();
        });
      });

      updateWeightedRemaining();
    }

    function addWeightedItem() {
      invalidateWeightedResult();
      weightedItems.push({
        id: nextWeightedId++,
        name: "اختبار جديد",
        percent: 0,
        score: ""
      });
      renderWeightedRows();
    }

    function calculateWeighted() {
      invalidateWeightedResult();
      const totalPct = totalWeightedPercent();
      if (weightedItems.some(item => {
        const percent = parseStrictNumber(item.percent);
        return !Number.isFinite(percent) || percent < 0 || percent > 100;
      })) {
        alert("أدخل وزنًا صحيحًا لكل اختبار بين 0 و100%.");
        return;
      }
      if (!Number.isFinite(totalPct) || Math.abs(totalPct - 100) > 0.000001) {
        alert("مجموع أوزان الاختبارات يجب أن يساوي 100% قبل حساب النسبة الموزونة.");
        return;
      }

      let sum = 0;
      for (const item of weightedItems) {
        const pct = parseStrictNumber(item.percent);
        const hasScore = String(item.score).trim() !== "";
        const score = parseStrictNumber(item.score);
        if ((pct > 0 && !hasScore) || (hasScore && (!Number.isFinite(score) || score < 0 || score > 100))) {
          alert("أدخل درجة صحيحة بين 0 و100 لكل اختبار له وزن، أو اجعل وزن الاختبار غير المستخدم صفرًا.");
          return;
        }
        if (pct > 0) sum += score * (pct / 100);
      }

      weightedScore.textContent = sum.toFixed(2);
      weightedResult.classList.remove("hidden");
      ensureShareButtons(weightedResult, sum.toFixed(2), "النسبة الموزونة", {
        imageSubtitle: "نتيجتي في القبول الجامعي",
        resultLabel: "النسبة الموزونة",
        weightSuffix: "%",
        gpa: sum,
        stageLabel: "النسبة الموزونة للقبول الجامعي",
        subjects: weightedItems
          .filter((item) => parseStrictNumber(item.percent) > 0)
          .map((item) => ({
            name: item.name,
            grade: parseStrictNumber(item.score),
            weight: parseStrictNumber(item.percent)
          }))
      });
    }

    function resetWeightedScores() {
      weightedItems.forEach((item) => { item.score = ""; });
      weightedResult.classList.add("hidden");
      weightedScore.textContent = "0.00";
      removeShareButtons(weightedResult);
      renderWeightedRows();
    }

    if (weightedAddBtn) weightedAddBtn.addEventListener("click", addWeightedItem);
    if (weightedCalculateBtn) weightedCalculateBtn.addEventListener("click", calculateWeighted);
    if (weightedResetBtn) weightedResetBtn.addEventListener("click", resetWeightedScores);

    renderWeightedRows();
  }

  // ===== المحرك العكسي للهدف الأكاديمي وتحليل التأثير =====
  function hayyizCalculateMaxPossibleGpa(list) {
    if (!Array.isArray(list) || !list.length) return null;
    const valid = list.filter((s) => s.grade !== null && s.grade !== undefined && !isNaN(s.grade));
    if (!valid.length) return null;
    const maxList = valid.map((s) => ({ grade: 100, weight: s.weight }));
    return hayyizComputeWeightedGpa(maxList);
  }

  function hayyizCalculateSubjectImpacts(list) {
    if (!Array.isArray(list) || !list.length) return [];
    const valid = list.filter((s) => s.grade !== null && s.grade !== undefined && !isNaN(s.grade));
    if (!valid.length) return [];

    const baselineGpa = hayyizComputeWeightedGpa(valid);
    if (baselineGpa === null) return [];

    const impacts = valid.map((s, originalIndex) => {
      const grade = parseFloat(s.grade);
      const weight = parseFloat(s.weight);
      const headroom = Math.max(0, 100 - grade);

      let marginalImpact = 0;
      if (headroom > 0) {
        const testGradePlus1 = Math.min(100, grade + 1);
        const evalPlus1List = valid.map((item, idx) => ({
          grade: idx === originalIndex ? testGradePlus1 : item.grade,
          weight: item.weight
        }));
        const gpaPlus1 = hayyizComputeWeightedGpa(evalPlus1List);
        const deltaGrade = testGradePlus1 - grade;
        marginalImpact = deltaGrade > 0 && gpaPlus1 !== null ? (gpaPlus1 - baselineGpa) / deltaGrade : 0;
      }

      let maxGpaGain = 0;
      if (headroom > 0) {
        const evalMaxList = valid.map((item, idx) => ({
          grade: idx === originalIndex ? 100 : item.grade,
          weight: item.weight
        }));
        const gpaMax = hayyizComputeWeightedGpa(evalMaxList);
        maxGpaGain = gpaMax !== null ? Math.max(0, gpaMax - baselineGpa) : 0;
      }

      let priority = "منخفضة";
      if (headroom > 0) {
        if (maxGpaGain >= 1.2) priority = "عالية جدًا";
        else if (maxGpaGain >= 0.6) priority = "عالية";
        else if (maxGpaGain >= 0.2) priority = "متوسطة";
        else priority = "منخفضة";
      }

      return {
        index: originalIndex,
        name: s.name,
        grade: grade,
        weight: weight,
        headroom: headroom,
        marginalImpact: marginalImpact,
        maxGpaGain: maxGpaGain,
        priority: priority
      };
    });

    impacts.sort((a, b) => {
      if (Math.abs(b.maxGpaGain - a.maxGpaGain) > 1e-6) {
        return b.maxGpaGain - a.maxGpaGain;
      }
      return b.marginalImpact - a.marginalImpact;
    });

    return impacts;
  }

  function hayyizAnalyzeAcademicTarget(list, targetGpa) {
    if (!Array.isArray(list) || !list.length || targetGpa === null || targetGpa === undefined || isNaN(targetGpa)) {
      return null;
    }
    const valid = list.filter((s) => s.grade !== null && s.grade !== undefined && !isNaN(s.grade));
    if (!valid.length) return null;

    const currentGpa = hayyizComputeWeightedGpa(valid);
    if (currentGpa === null) return null;

    const maxPossibleGpa = hayyizCalculateMaxPossibleGpa(valid);
    const totalWeight = valid.reduce((sum, s) => sum + (parseFloat(s.weight) || 0), 0);
    const currentWeightedSum = valid.reduce((sum, s) => sum + s.grade * s.weight, 0);
    const targetWeightedSum = targetGpa * totalWeight;
    const neededIncrease = targetWeightedSum - currentWeightedSum;

    if (targetGpa <= currentGpa + 0.00001) {
      return {
        status: "achieved",
        currentGpa: currentGpa,
        targetGpa: targetGpa,
        maxPossibleGpa: maxPossibleGpa,
        gapToTarget: 0,
        isPossible: true,
        recommendedGrades: valid.map((s) => ({
          name: s.name,
          currentGrade: s.grade,
          requiredGrade: s.grade,
          weight: s.weight,
          impactPriority: "منخفضة"
        })),
        verifiedGpa: currentGpa
      };
    }

    if (targetGpa > maxPossibleGpa + 0.00001 || targetGpa > 100) {
      return {
        status: "impossible",
        currentGpa: currentGpa,
        targetGpa: targetGpa,
        maxPossibleGpa: maxPossibleGpa,
        gapToMax: maxPossibleGpa - currentGpa,
        isPossible: false,
        recommendedGrades: [],
        verifiedGpa: null
      };
    }

    const totalHeadroomWeighted = valid.reduce((sum, s) => sum + (100 - s.grade) * s.weight, 0);
    const ratio = totalHeadroomWeighted > 0 ? neededIncrease / totalHeadroomWeighted : 0;

    const rawRecommended = valid.map((s) => {
      const headroom = 100 - s.grade;
      const reqExact = headroom > 0 ? s.grade + ratio * headroom : s.grade;
      return Math.min(100, Math.max(s.grade, reqExact));
    });

    const roundedRecommended = rawRecommended.map((req, i) => {
      if (req >= 100) return 100;
      const current = valid[i].grade;
      let rounded = Math.ceil(req * 100) / 100;
      if (rounded < current) rounded = current;
      if (rounded > 100) rounded = 100;
      return rounded;
    });

    const evalList = valid.map((s, i) => ({ grade: roundedRecommended[i], weight: s.weight }));
    let verifiedGpa = hayyizComputeWeightedGpa(evalList);

    if (verifiedGpa < targetGpa - 1e-5) {
      const sortedIndices = valid
        .map((s, i) => ({ i, weight: s.weight, headroom: 100 - roundedRecommended[i] }))
        .filter((x) => x.headroom > 1e-4)
        .sort((a, b) => b.weight - a.weight);

      for (let item of sortedIndices) {
        while (verifiedGpa < targetGpa - 1e-5 && roundedRecommended[item.i] < 100) {
          roundedRecommended[item.i] = Math.min(100, Math.round((roundedRecommended[item.i] + 0.01) * 100) / 100);
          evalList[item.i].grade = roundedRecommended[item.i];
          verifiedGpa = hayyizComputeWeightedGpa(evalList);
        }
        if (verifiedGpa >= targetGpa - 1e-5) break;
      }
    }

    const subjectImpacts = hayyizCalculateSubjectImpacts(valid);
    const impactMap = {};
    subjectImpacts.forEach((imp) => {
      impactMap[imp.index] = imp;
    });

    const recommendedGrades = valid.map((s, i) => {
      const imp = impactMap[i] || {};
      return {
        name: s.name,
        currentGrade: s.grade,
        requiredGrade: roundedRecommended[i],
        weight: s.weight,
        impactPriority: imp.priority || "متوسطة"
      };
    });

    return {
      status: "reachable",
      currentGpa: currentGpa,
      targetGpa: targetGpa,
      maxPossibleGpa: maxPossibleGpa,
      gapToTarget: targetGpa - currentGpa,
      isPossible: true,
      recommendedGrades: recommendedGrades,
      verifiedGpa: verifiedGpa
    };
  }

  function isBehaviorOrAttendance(name) {
    if (!name || typeof name !== 'string') return false;
    const normalized = name.trim().toLowerCase();
    return (
      normalized.includes("سلوك") ||
      normalized.includes("مواظب")
    );
  }

  function hayyizShowGpaTasksPrompt(recommendedGrades, targetGpa) {
    if (!Array.isArray(recommendedGrades) || !recommendedGrades.length) return;

    const oldModal = document.getElementById("gpa-tasks-confirm-modal");
    if (oldModal) oldModal.remove();

    const modal = document.createElement("div");
    modal.id = "gpa-tasks-confirm-modal";
    modal.className = "modal";
    if (typeof modal.setAttribute === "function") {
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "gpa-tasks-confirm-title");
    }

    const content = document.createElement("div");
    content.className = "modal-content";
    content.style.cssText = "max-width:420px; text-align:center;";

    const title = document.createElement("h3");
    title.id = "gpa-tasks-confirm-title";
    title.style.cssText = "margin:0 0 0.75rem; font-size:1.2rem;";
    title.textContent = "هل تريد إنشاء المهام تلقائيًا؟";

    const desc = document.createElement("p");
    desc.style.cssText = "color:var(--text-muted); margin:0 0 1.25rem; line-height:1.8;";
    desc.textContent = "سيتم إنشاء مهمة لكل مادة موجودة في خطة المعدل الأكاديمي.";

    const actions = document.createElement("div");
    actions.className = "modal-actions";
    actions.style.cssText = "display:flex; gap:0.75rem; justify-content:center; flex-wrap:wrap;";

    const createBtn = document.createElement("button");
    createBtn.type = "button";
    createBtn.className = "btn btn-primary";
    createBtn.textContent = "إنشاء المهام";

    const skipBtn = document.createElement("button");
    skipBtn.type = "button";
    skipBtn.className = "btn btn-outline";
    skipBtn.textContent = "ليس الآن";

    const closeModal = () => modal.remove();

    createBtn.addEventListener("click", () => {
      hayyizSyncGpaTargetTasks(recommendedGrades, targetGpa);
      closeModal();
    });
    skipBtn.addEventListener("click", closeModal);

    actions.appendChild(createBtn);
    actions.appendChild(skipBtn);
    content.appendChild(title);
    content.appendChild(desc);
    content.appendChild(actions);
    modal.appendChild(content);
    if (document.body && typeof document.body.appendChild === "function") {
      document.body.appendChild(modal);
      if (typeof createBtn.focus === "function") createBtn.focus();
    }
  }

  function hayyizSyncGpaTargetTasks(recommendedGrades, targetGpa) {
    if (!Array.isArray(recommendedGrades) || typeof hayyizGetTodos !== 'function') return 0;

    const todos = hayyizGetTodos();
    let createdOrUpdatedCount = 0;
    let todosChanged = false;

    const priorityMap = {
      "عالية جدًا": "high",
      "عالية": "high",
      "متوسطة": "medium",
      "منخفضة": "low"
    };

    recommendedGrades.forEach((rg) => {
      if (!rg || !rg.name) return;

      // 1. استثناء المواظبة والسلوك
      if (isBehaviorOrAttendance(rg.name)) return;

      // 2. التحقق من حاجة المادة للتحسين
      const diff = (rg.requiredGrade || 0) - (rg.currentGrade || 0);
      if (diff <= 0.001) return;

      const taskTitle = "رفع درجة مادة " + rg.name;
      const notesText = "الدرجة الحالية: " + rg.currentGrade.toFixed(2) + " | المطلوبة: " + rg.requiredGrade.toFixed(2) + " للوصول إلى هدف " + targetGpa.toFixed(2) + "%";

      // 3. البحث فقط عن مهمة منشأة سابقاً من أداة تحليل الهدف (source === "gpa-target-analysis")
      const existingIdx = todos.findIndex((t) => {
        if (!t) return false;
        if (t.source !== "gpa-target-analysis") return false;
        if (t.gpaSubject && t.gpaSubject === rg.name) return true;
        if (t.text && t.text.trim() === taskTitle) return true;
        return false;
      });

      if (existingIdx >= 0) {
        // تحديث المهمة الموجودة ببيانات الهدف الجديدة إن اختلفت
        const existingTask = todos[existingIdx];
        if (existingTask.gpaRequiredGrade !== rg.requiredGrade || existingTask.gpaTarget !== targetGpa) {
          existingTask.notes = notesText;
          existingTask.gpaTarget = targetGpa;
          existingTask.gpaRequiredGrade = rg.requiredGrade;
          existingTask.priority = priorityMap[rg.impactPriority] || existingTask.priority || "medium";
          existingTask.updated = Date.now();
          todosChanged = true;
          createdOrUpdatedCount++;
        }
      } else {
        // إنشاء مهمة جديدة مع وسم المصدر الصريح للحماية من تعديل المهام اليدوية
        const newTodo = {
          id: typeof hayyizGenerateId === 'function' ? hayyizGenerateId() : 'h_' + Date.now() + Math.random().toString(36).slice(2, 6),
          text: taskTitle,
          notes: notesText,
          priority: priorityMap[rg.impactPriority] || "medium",
          completed: false,
          status: "todo",
          created: Date.now(),
          source: "gpa-target-analysis",
          gpaSubject: rg.name,
          gpaTarget: targetGpa,
          gpaRequiredGrade: rg.requiredGrade
        };
        todos.push(newTodo);
        todosChanged = true;
        createdOrUpdatedCount++;
      }
    });

    if (todosChanged) {
      if (typeof hayyizSaveTodos === 'function') {
        hayyizSaveTodos(todos);
      } else if (typeof hayyizSaveJSON === 'function') {
        hayyizSaveJSON('hayyiz-todos', todos);
      } else {
        hayyizStorage.setItem('hayyiz-todos', JSON.stringify(todos));
      }
    }

    return createdOrUpdatedCount;
  }

  // تصدير الدوال للمحيط العام للاستخدام والاختبار
  if (typeof window !== "undefined") {
    window.hayyizCalculateMaxPossibleGpa = hayyizCalculateMaxPossibleGpa;
    window.hayyizCalculateSubjectImpacts = hayyizCalculateSubjectImpacts;
    window.hayyizAnalyzeAcademicTarget = hayyizAnalyzeAcademicTarget;
    window.hayyizCalculateRequiredScore = hayyizCalculateRequiredScore;
    window.initRequiredScorePage = initRequiredScorePage;
    window.refreshWhatNeedUI = refreshWhatNeedUI;
    window.renderGoalAndWhatIf = renderGoalAndWhatIf;
    window.isBehaviorOrAttendance = isBehaviorOrAttendance;
    window.hayyizShowGpaTasksPrompt = hayyizShowGpaTasksPrompt;
    window.hayyizSyncGpaTargetTasks = hayyizSyncGpaTargetTasks;
  }

  // ===== الهدف الأكاديمي و سيناريو "ماذا لو؟" =====
  let whatIfActive = false;

  function ensurePlanningPanel(parentCard) {
    let panel = document.getElementById("hayyiz-gpa-planning");
    if (panel) return panel;
    panel = document.createElement("div");
    panel.id = "hayyiz-gpa-planning";
    panel.className = "gpa-planning";
    panel.style.cssText = "margin-top:1.5rem;";
    parentCard.appendChild(panel);
    return panel;
  }

  function renderGoalAndWhatIf(list, realGpa, parentCard) {
    const panel = ensurePlanningPanel(parentCard);
    panel.replaceChildren();
    panel.style.display = "block";

    // --- بطاقة الهدف الأكاديمي ---
    const goalCard = document.createElement("div");
    goalCard.className = "card";
    goalCard.style.cssText = "margin:0 0 1rem; padding:1.1rem 1.25rem; box-shadow:var(--shadow);";

    const goalHead = document.createElement("div");
    goalHead.style.cssText = "display:flex; align-items:center; justify-content:space-between; gap:0.75rem; flex-wrap:wrap; margin-bottom:0.75rem;";
    const goalTitle = document.createElement("h3");
    goalTitle.style.cssText = "font-size:1.05rem; margin:0;";
    goalTitle.innerHTML = '<i class="fa-solid fa-bullseye" aria-hidden="true"></i> هدفك الأكاديمي';
    goalHead.appendChild(goalTitle);
    goalCard.appendChild(goalHead);

    const existingGoal = typeof hayyizGetAcademicGoal === "function" ? hayyizGetAcademicGoal() : null;
    const targetVal = existingGoal && typeof existingGoal.target === "number" ? existingGoal.target : "";

    const goalForm = document.createElement("div");
    goalForm.className = "todo-options";
    goalForm.style.marginBottom = "0.75rem";
    goalForm.innerHTML =
      '<div class="option-field"><label>معدلك الحالي</label>' +
      '<input type="text" id="goal-current-display" readonly value="' + realGpa.toFixed(2) + '%"></div>' +
      '<div class="option-field"><label>معدلك المستهدف</label>' +
      '<input type="number" id="goal-target-input" min="0" max="100" step="0.01" placeholder="مثال: 95" value="' +
      (targetVal !== "" ? targetVal : "") + '"></div>';
    goalCard.appendChild(goalForm);

    const gapEl = document.createElement("p");
    gapEl.id = "goal-gap-text";
    gapEl.style.cssText = "margin:0.35rem 0 0.75rem; color:var(--text-muted); font-size:0.95rem;";
    goalCard.appendChild(gapEl);

    const progressWrap = document.createElement("div");
    progressWrap.className = "timer-progress";
    progressWrap.style.cssText = "height:10px; margin-bottom:0.85rem;";
    const progressBar = document.createElement("div");
    progressBar.className = "progress-bar";
    progressBar.id = "goal-progress-bar";
    progressBar.style.width = "0%";
    progressWrap.appendChild(progressBar);
    goalCard.appendChild(progressWrap);

    const saveGoalBtn = document.createElement("button");
    saveGoalBtn.type = "button";
    saveGoalBtn.className = "btn btn-primary btn-sm";
    saveGoalBtn.innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> حفظ الهدف';
    saveGoalBtn.addEventListener("click", () => {
      const t = parseFloat(document.getElementById("goal-target-input").value);
      if (isNaN(t) || t < 0 || t > 100) {
        alert("أدخل هدفاً بين 0 و 100");
        return;
      }
      if (typeof hayyizSaveAcademicGoal === "function") {
        hayyizSaveAcademicGoal({ target: t, updatedAt: Date.now() });
      }
      updateGoalGapUI(realGpa, t);
      alert("تم حفظ هدفك الدراسي بنجاح");
    });
    goalCard.appendChild(saveGoalBtn);
    panel.appendChild(goalCard);

    updateGoalGapUI(realGpa, targetVal !== "" ? targetVal : null);

    // --- بطاقة "ماذا أحتاج للوصول إلى هدفي؟" ---
    const needCard = document.createElement("div");
    needCard.className = "card";
    needCard.id = "hayyiz-what-need-card";
    needCard.style.cssText = "margin:0 0 1rem; padding:1.1rem 1.25rem; box-shadow:var(--shadow);";

    const needTitle = document.createElement("h3");
    needTitle.style.cssText = "font-size:1.05rem; margin:0 0 0.5rem;";
    needTitle.innerHTML = '<i class="fa-solid fa-compass-drafting" aria-hidden="true"></i> ماذا أحتاج للوصول إلى هدفي؟';
    needCard.appendChild(needTitle);

    const needBody = document.createElement("div");
    needBody.id = "whatneed-body";
    needBody.style.cssText = "margin-top:0.75rem;";
    needCard.appendChild(needBody);

    panel.appendChild(needCard);

    // --- سيناريو "ماذا لو؟" ---
    const whatCard = document.createElement("div");
    whatCard.className = "card";
    whatCard.id = "hayyiz-whatif-card";
    whatCard.style.cssText = "margin:0; padding:1.1rem 1.25rem; box-shadow:var(--shadow);";

    const whatTitle = document.createElement("h3");
    whatTitle.style.cssText = "font-size:1.05rem; margin:0 0 0.5rem;";
    whatTitle.innerHTML = '<i class="fa-solid fa-flask" aria-hidden="true"></i> سيناريو ماذا لو؟';
    whatCard.appendChild(whatTitle);

    const whatDesc = document.createElement("p");
    whatDesc.style.cssText = "color:var(--text-muted); font-size:0.92rem; margin:0 0 0.85rem;";
    whatDesc.textContent = "جرب درجات مستهدفة مفترضة وشاهد تأثيرها المباشر على المعدل.";
    whatCard.appendChild(whatDesc);

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn-outline";
    toggleBtn.id = "whatif-toggle-btn";
    toggleBtn.innerHTML = whatIfActive
      ? '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i> إخفاء السيناريو'
      : '<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> فتح سيناريو ماذا لو؟';
    whatCard.appendChild(toggleBtn);

    const calcNeededInsteadBtn = document.createElement("button");
    calcNeededInsteadBtn.type = "button";
    calcNeededInsteadBtn.className = "btn btn-secondary btn-sm";
    calcNeededInsteadBtn.style.cssText = "margin-right:0.5rem;";
    calcNeededInsteadBtn.innerHTML = '<i class="fa-solid fa-calculator" aria-hidden="true"></i> احسب لي الدرجات المطلوبة بدلًا من التجربة يدويًا';
    calcNeededInsteadBtn.addEventListener("click", () => {
      needCard.scrollIntoView({ behavior: "smooth" });
      const targetInput = document.getElementById("goal-target-input");
      if (targetInput) targetInput.focus();
    });
    whatCard.appendChild(calcNeededInsteadBtn);

    const whatBody = document.createElement("div");
    whatBody.id = "whatif-body";
    whatBody.style.display = whatIfActive ? "block" : "none";
    whatBody.style.marginTop = "1rem";
    whatCard.appendChild(whatBody);

    toggleBtn.addEventListener("click", () => {
      whatIfActive = !whatIfActive;
      whatBody.style.display = whatIfActive ? "block" : "none";
      toggleBtn.innerHTML = whatIfActive
        ? '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i> إخفاء السيناريو'
        : '<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> فتح سيناريو ماذا لو؟';
      if (whatIfActive) renderWhatIfBody(whatBody, list, realGpa);
    });

    if (whatIfActive) renderWhatIfBody(whatBody, list, realGpa);

    panel.appendChild(whatCard);

    // تحديث تفاصيل "ماذا أحتاج؟"
    refreshWhatNeedUI(list, realGpa, targetVal !== "" ? targetVal : null);

    // ربط إدخال الهدف بتحديث النتائج تفاعليًا
    const targetInputEl = document.getElementById("goal-target-input");
    if (targetInputEl) {
      targetInputEl.addEventListener("input", () => {
        const val = parseFloat(targetInputEl.value);
        const t = !isNaN(val) && val >= 0 && val <= 100 ? val : null;
        updateGoalGapUI(realGpa, t);
        refreshWhatNeedUI(list, realGpa, t);
      });
    }
  }

  function refreshWhatNeedUI(list, realGpa, targetGpa) {
    const container = document.getElementById("whatneed-body");
    if (!container) return;

    let calcBtnWrap = container.querySelector(".whatneed-calc-wrap");
    if (!calcBtnWrap) {
      container.replaceChildren();
      calcBtnWrap = document.createElement("div");
      calcBtnWrap.className = "whatneed-calc-wrap";
      calcBtnWrap.style.marginBottom = "0.75rem";
      const calcBtn = document.createElement("button");
      calcBtn.type = "button";
      calcBtn.className = "btn btn-primary btn-sm";
      calcBtn.innerHTML = '<i class="fa-solid fa-calculator" aria-hidden="true"></i> احسب المطلوب';

      const handleCalculateNeeded = () => {
        const targetInput = document.getElementById("goal-target-input");
        const rawVal = targetInput ? targetInput.value.trim() : "";
        const val = parseFloat(rawVal);
        if (rawVal === "" || isNaN(val) || val < 0 || val > 100) {
          alert("يرجى إدخال معدل مستهدف صحيح بين 0 و 100 لحساب الدرجات المطلوبة.");
          if (targetInput) targetInput.focus();
          return;
        }
        updateGoalGapUI(realGpa, val);
        const analysisResult = renderTargetAnalysisDetails(container, list, realGpa, val);
        if (analysisResult && analysisResult.status === "reachable") {
          hayyizShowGpaTasksPrompt(analysisResult.recommendedGrades, val);
        }
      };

      calcBtn.addEventListener("click", handleCalculateNeeded);
      calcBtnWrap.appendChild(calcBtn);
      container.appendChild(calcBtnWrap);
    }

    if (targetGpa !== null && targetGpa !== undefined && !isNaN(targetGpa) && targetGpa >= 0 && targetGpa <= 100) {
      renderTargetAnalysisDetails(container, list, realGpa, targetGpa);
    } else {
      const oldDetails = container.querySelector(".whatneed-details");
      if (oldDetails) oldDetails.remove();

      const details = document.createElement("div");
      details.className = "whatneed-details";

      const promptText = document.createElement("p");
      promptText.style.cssText = "color:var(--text-muted); font-size:0.95rem; margin:0 0 0.75rem;";
      promptText.textContent = "أدخل معدلك المستهدف أعلاه ثم اضغط على «احسب المطلوب» لحساب الدرجات المطلوبة.";
      details.appendChild(promptText);

      renderSubjectImpactsSection(details, list);
      container.appendChild(details);
    }
  }

  function renderTargetAnalysisDetails(container, list, realGpa, targetGpa) {
    // إزالة التفاصيل القديمة مع الإبقاء على زر الحساب إن وجد
    const oldDetails = container.querySelector(".whatneed-details");
    if (oldDetails) oldDetails.remove();

    const details = document.createElement("div");
    details.className = "whatneed-details";
    details.style.cssText = "margin-top:0.75rem;";

    const introText = document.createElement("p");
    introText.style.cssText = "color:var(--text-muted); font-size:0.93rem; margin:0 0 0.85rem;";
    introText.textContent = `بناءً على درجاتك الحالية وهدفك ${targetGpa.toFixed(2)}، نحسب الدرجات المطلوبة في المواد التي يمكنك تحسينها:`;
    details.appendChild(introText);

    const result = hayyizAnalyzeAcademicTarget(list, targetGpa);

    if (!result) {
      container.appendChild(details);
      return null;
    }

    if (result.status === "achieved") {
      const msg = document.createElement("div");
      msg.className = "dash-alert ok";
      msg.style.cssText = "background:color-mix(in srgb, var(--success) 12%, var(--bg)); color:var(--text); padding:0.85rem; border-radius:10px; margin-bottom:1rem;";
      msg.innerHTML = `<strong><i class="fa-solid fa-circle-check" style="color:var(--success);"></i> الهدف محقق بالفعل!</strong><br>معدلك الحالي (${realGpa.toFixed(2)}%) يتجاوز أو يساوي هدفك (${targetGpa.toFixed(2)}%).`;
      details.appendChild(msg);
    } else if (result.status === "impossible") {
      const msg = document.createElement("div");
      msg.className = "dash-alert warn";
      msg.style.cssText = "background:color-mix(in srgb, var(--danger) 12%, var(--bg)); color:var(--text); padding:0.85rem; border-radius:10px; margin-bottom:1rem;";
      msg.innerHTML =
        `<strong><i class="fa-solid fa-triangle-exclamation" style="color:var(--danger);"></i> الهدف غير ممكن بالدرجات الحالية</strong><br>` +
        `هدفك: <strong>${targetGpa.toFixed(2)}%</strong> | أقصى معدل ممكن: <strong>${result.maxPossibleGpa.toFixed(2)}%</strong><br>` +
        `الفرق: <strong>${result.gapToMax.toFixed(2)} نقطة</strong><br>` +
        `<span style="font-size:0.88rem; color:var(--text-muted);">للوصول إلى ${result.maxPossibleGpa.toFixed(2)}% تحتاج الحصول على 100 في جميع المواد القابلة للتحسين.</span>`;
      details.appendChild(msg);
    } else if (result.status === "reachable") {
      const headerBox = document.createElement("div");
      headerBox.style.cssText = "background:var(--bg); border:1px solid var(--border); border-radius:12px; padding:0.85rem 1rem; margin-bottom:1rem;";
      headerBox.innerHTML =
        `<div style="font-weight:700; font-size:1rem; color:var(--primary); margin-bottom:0.2rem;">للوصول إلى ${targetGpa.toFixed(2)}%</div>` +
        `<div style="font-size:0.88rem; color:var(--text-muted);">الزيادة المطلوبة في المعدل: +${result.gapToTarget.toFixed(2)} نقطة | النتيجة المحققة حسابيًا: <strong>${result.verifiedGpa.toFixed(2)}%</strong></div>`;
      details.appendChild(headerBox);

      // جدول الدرجات المطلوبة (Responsive)
      const tableWrap = document.createElement("div");
      tableWrap.style.cssText = "overflow-x:auto; margin-bottom:1rem;";

      const table = document.createElement("table");
      table.style.cssText = "width:100%; border-collapse:collapse; font-size:0.92rem; text-align:right;";
      table.innerHTML = `
        <thead>
          <tr style="border-bottom:2px solid var(--border); background:var(--bg);">
            <th style="padding:8px 10px;">المادة</th>
            <th style="padding:8px 10px; text-align:center;">الدرجة الحالية</th>
            <th style="padding:8px 10px; text-align:center;">الدرجة المطلوبة</th>
            <th style="padding:8px 10px; text-align:center;">الوزن</th>
            <th style="padding:8px 10px; text-align:center;">التأثير</th>
          </tr>
        </thead>
        <tbody>
          ${result.recommendedGrades.map((rg) => `
            <tr style="border-bottom:1px solid var(--border);">
              <td style="padding:8px 10px; font-weight:600;">${escapeHtml(rg.name)}</td>
              <td style="padding:8px 10px; text-align:center;">${rg.currentGrade.toFixed(2)}</td>
              <td style="padding:8px 10px; text-align:center; font-weight:700; color:var(--primary);">${rg.requiredGrade.toFixed(2)}</td>
              <td style="padding:8px 10px; text-align:center;">${rg.weight}</td>
              <td style="padding:8px 10px; text-align:center;">
                <span style="font-size:0.8rem; padding:2px 8px; border-radius:12px; background:var(--bg); border:1px solid var(--border);">${rg.impactPriority}</span>
              </td>
            </tr>
          `).join("")}
        </tbody>
      `;
      tableWrap.appendChild(table);
      details.appendChild(tableWrap);

      const taskNotice = document.createElement("p");
      taskNotice.style.cssText = "font-size:0.88rem; color:var(--text-muted); margin-bottom:1rem;";
      taskNotice.innerHTML = '<i class="fa-solid fa-square-check" style="color:var(--success);" aria-hidden="true"></i> يمكنك إنشاء مهام دراسية لهذه المواد بعد تأكيدك في النافذة المنبثقة.';
      details.appendChild(taskNotice);

      // زر نقل الخطة إلى ماذا لو
      const tryPlanBtn = document.createElement("button");
      tryPlanBtn.type = "button";
      tryPlanBtn.className = "btn btn-primary btn-sm";
      tryPlanBtn.style.cssText = "margin-bottom:1rem;";
      tryPlanBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> جرّب هذه الخطة في ماذا لو؟';
      tryPlanBtn.addEventListener("click", () => {
        whatIfActive = true;
        const whatBody = document.getElementById("whatif-body");
        const toggleBtn = document.getElementById("whatif-toggle-btn");
        if (whatBody) whatBody.style.display = "block";
        if (toggleBtn) {
          toggleBtn.innerHTML = '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i> إخفاء السيناريو';
        }
        renderWhatIfBody(whatBody, list, realGpa);

        // تعبئة المدخلات بالأرقام المقترحة
        const inputs = document.querySelectorAll("#whatif-body .whatif-input");
        inputs.forEach((inp) => {
          const idx = parseInt(inp.dataset.index, 10);
          const validItem = list.filter((s) => s.grade !== null && s.grade !== undefined && !isNaN(s.grade))[idx];
          if (validItem) {
            const rec = result.recommendedGrades.find((r) => r.name === validItem.name);
            if (rec) {
              inp.value = rec.requiredGrade.toFixed(2);
            }
          }
        });
        refreshWhatIf(list, realGpa);
        const whatCard = document.getElementById("hayyiz-whatif-card");
        if (whatCard) whatCard.scrollIntoView({ behavior: "smooth" });
      });
      details.appendChild(tryPlanBtn);
    }

    const shareRows = result.recommendedGrades && result.recommendedGrades.length
      ? result.recommendedGrades.map((grade) => ({
          label: grade.name,
          value: grade.requiredGrade.toFixed(2),
          meta: `الحالي ${grade.currentGrade.toFixed(2)} · الوزن ${grade.weight}%`
        }))
      : list.filter((subject) => subject.grade !== null && subject.grade !== undefined && !isNaN(subject.grade))
          .map((subject) => ({
            label: subject.name,
            value: Number(subject.grade).toFixed(2),
            meta: `الوزن ${subject.weight}`
          }));
    if (result.status === "impossible" && result.maxPossibleGpa !== undefined) {
      shareRows.unshift({ label: "أقصى معدل ممكن", value: result.maxPossibleGpa.toFixed(2) });
    }
    const targetShareValue = result.status === "achieved"
      ? "الهدف محقق"
      : result.status === "impossible"
        ? "الهدف غير ممكن"
        : result.verifiedGpa.toFixed(2);
    ensureShareButtons(details, targetShareValue, "تحليل الهدف الأكاديمي", {
      imageSubtitle: "تحليل الوصول إلى المعدل المستهدف",
      resultLabel: "نتيجة تحليل الهدف",
      resultValue: targetShareValue,
      stageLabel: `الحالي ${realGpa.toFixed(2)}% · المستهدف ${targetGpa.toFixed(2)}%`,
      detailsTitle: "ملخص درجات المواد",
      summaryRows: shareRows
    });

    renderSubjectImpactsSection(details, list);
    container.appendChild(details);
    return result;
  }

  function renderSubjectImpactsSection(container, list) {
    const valid = list.filter((s) => s.grade !== null && s.grade !== undefined && !isNaN(s.grade));
    if (!valid.length) return;

    const impacts = hayyizCalculateSubjectImpacts(valid);
    if (!impacts.length) return;

    const wrap = document.createElement("div");
    wrap.style.cssText = "margin-top:1.25rem; border-top:1px dashed var(--border); padding-top:1rem;";

    const title = document.createElement("h4");
    title.style.cssText = "font-size:0.98rem; margin:0 0 0.5rem; color:var(--text);";
    title.innerHTML = '<i class="fa-solid fa-fire" style="color:var(--warning);" aria-hidden="true"></i> أين أركز جهدي؟ (أكثر المواد تأثيرًا على معدلك)';
    wrap.appendChild(title);

    const desc = document.createElement("p");
    desc.style.cssText = "color:var(--text-muted); font-size:0.88rem; margin:0 0 0.75rem;";
    desc.textContent = "بناءً على أوزان موادك الحالية وفرصة تحسين كل مادة، هذه المواد تمنحك أكبر فرصة لرفع معدلك الحقيقي:";
    wrap.appendChild(desc);

    const listEl = document.createElement("div");
    listEl.style.cssText = "display:flex; flex-direction:column; gap:0.5rem;";

    impacts.forEach((imp, rank) => {
      const item = document.createElement("div");
      item.style.cssText = "background:var(--bg); border:1px solid var(--border); border-radius:10px; padding:0.65rem 0.85rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem;";

      const left = document.createElement("div");
      left.style.cssText = "display:flex; align-items:center; gap:0.6rem;";

      const rankBadge = document.createElement("span");
      rankBadge.style.cssText = "width:24px; height:24px; border-radius:50%; background:var(--primary); color:#fff; display:flex; align-items:center; justify-content:center; font-size:0.8rem; font-weight:700;";
      rankBadge.textContent = String(rank + 1);

      const subInfo = document.createElement("div");
      subInfo.innerHTML =
        `<strong style="font-size:0.92rem; color:var(--text);">${escapeHtml(imp.name)}</strong> ` +
        `<span style="font-size:0.8rem; color:var(--text-muted);">(الدرجة: ${imp.grade.toFixed(2)} / 100 · الوزن: ${imp.weight})</span>`;

      left.appendChild(rankBadge);
      left.appendChild(subInfo);

      const right = document.createElement("div");
      right.style.cssText = "font-size:0.85rem; display:flex; align-items:center; gap:0.6rem;";

      const gainText = document.createElement("span");
      gainText.style.cssText = "color:var(--primary); font-weight:700;";
      gainText.textContent = `أقصى تأثير محتمل: +${imp.maxGpaGain.toFixed(2)}`;

      const priTag = document.createElement("span");
      priTag.style.cssText = "padding:2px 8px; border-radius:12px; font-size:0.78rem; font-weight:600; border:1px solid var(--border); background:var(--bg-card);";
      if (imp.priority === "عالية جدًا" || imp.priority === "عالية") {
        priTag.style.color = "var(--primary)";
        priTag.style.borderColor = "var(--primary)";
      }
      priTag.textContent = `الأولوية: ${imp.priority}`;

      right.appendChild(gainText);
      right.appendChild(priTag);

      item.appendChild(left);
      item.appendChild(right);
      listEl.appendChild(item);
    });

    wrap.appendChild(listEl);
    container.appendChild(wrap);
  }

  function updateGoalGapUI(current, target) {
    const gapEl = document.getElementById("goal-gap-text");
    const bar = document.getElementById("goal-progress-bar");
    if (!gapEl) return;
    if (target === null || target === undefined || isNaN(target)) {
      gapEl.textContent = "حدّد معدلاً مستهدفاً لترى المسافة المتبقية.";
      if (bar) bar.style.width = "0%";
      return;
    }
    const gap = target - current;
    if (gap > 0.009) {
      gapEl.textContent = "متبقي " + gap.toFixed(1) + " نقطة مئوية للوصول إلى هدفك.";
    } else if (gap < -0.009) {
      gapEl.textContent = "أنت تتجاوز هدفك بـ " + Math.abs(gap).toFixed(1) + " نقطة مئوية.";
    } else {
      gapEl.textContent = "حققت هدفك تماماً!";
    }
    if (bar) {
      const pct = target > 0 ? Math.min(100, Math.max(0, (current / target) * 100)) : 0;
      bar.style.width = pct.toFixed(1) + "%";
      bar.style.background = gap <= 0 ? "var(--success)" : "var(--primary)";
    }
  }

  function renderWhatIfBody(container, realList, realGpa) {
    container.replaceChildren();

    const rows = document.createElement("div");
    rows.className = "subjects-list";

    realList.forEach((s, i) => {
      if (s.realGrade === null || s.realGrade === undefined || isNaN(s.realGrade)) return;
      const row = document.createElement("div");
      row.className = "subject-row";
      const label = document.createElement("label");
      label.textContent = s.name + " ";
      const tag = document.createElement("span");
      tag.className = "weight-tag";
      tag.textContent = "وزن " + s.weight;
      label.appendChild(tag);
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.max = "100";
      input.step = "0.01";
      input.className = "grade-input whatif-input";
      input.dataset.index = String(i);
      input.value = String(s.realGrade);
      input.placeholder = "درجة افتراضية";
      row.appendChild(label);
      row.appendChild(input);
      rows.appendChild(row);
    });
    container.appendChild(rows);

    const summary = document.createElement("div");
    summary.className = "gpa-result";
    summary.style.marginTop = "1rem";
    summary.id = "whatif-summary";
    container.appendChild(summary);

    const impactBox = document.createElement("div");
    impactBox.id = "whatif-impact";
    impactBox.style.cssText = "margin-top:0.75rem; color:var(--text-muted); font-size:0.92rem;";
    container.appendChild(impactBox);

    container.querySelectorAll(".whatif-input").forEach((inp) => {
      inp.addEventListener("input", () => refreshWhatIf(realList, realGpa));
    });

    refreshWhatIf(realList, realGpa);
  }

  function refreshWhatIf(realList, realGpa) {
    const inputs = document.querySelectorAll("#whatif-body .whatif-input");
    const hypo = realList.map((s) => ({ name: s.name, weight: s.weight, grade: s.realGrade }));
    inputs.forEach((inp) => {
      const idx = parseInt(inp.dataset.index, 10);
      const v = parseFloat(inp.value);
      if (!isNaN(v) && v >= 0 && v <= 100 && hypo[idx]) {
        hypo[idx].grade = v;
      }
    });

    let hypoGpa = null;
    if (typeof hayyizComputeWeightedGpa === "function") {
      hypoGpa = hayyizComputeWeightedGpa(hypo.map((s) => ({ grade: s.grade, weight: s.weight })));
    }
    const summary = document.getElementById("whatif-summary");
    if (!summary || hypoGpa === null) return;

    const delta = hypoGpa - realGpa;
    const deltaText = (delta >= 0 ? "+" : "") + delta.toFixed(2);

    summary.innerHTML =
      '<div style="display:flex; flex-wrap:wrap; gap:1rem; justify-content:center; text-align:center;">' +
      '<div><div class="gpa-score" style="font-size:1.6rem;">' + realGpa.toFixed(2) + '</div>' +
      '<div class="gpa-label">المعدل الحالي</div></div>' +
      '<div><div class="gpa-score" style="font-size:1.6rem; color:var(--primary);">' + hypoGpa.toFixed(2) + '</div>' +
      '<div class="gpa-label">معدل «ماذا لو؟»</div></div>' +
      '<div><div class="gpa-score" style="font-size:1.6rem;">' + deltaText + '</div>' +
      '<div class="gpa-label">التغيير</div></div>' +
      '</div>';
    ensureShareButtons(summary, deltaText, "مقارنة ماذا لو", {
      imageSubtitle: "مقارنة المعدل الحالي بالسيناريو الافتراضي",
      resultLabel: "معدل ماذا لو؟",
      resultValue: hypoGpa.toFixed(2),
      stageLabel: "مقارنة المعدل",
      detailsTitle: "ملخص السيناريو",
      summaryRows: [
        { label: "المعدل الحالي", value: realGpa.toFixed(2) },
        { label: "معدل ماذا لو؟", value: hypoGpa.toFixed(2) },
        { label: "التغيير", value: deltaText }
      ]
    });
  }

  // ===== مشاركة النتائج =====
  function removeShareButtons(container) {
    const old = container.querySelector(".share-result-wrap");
    if (old) old.remove();
  }

  function ensureShareButtons(container, scoreValue, label, imageData) {
    removeShareButtons(container);

    const wrap = document.createElement("div");
    wrap.className = "share-result-wrap";
    wrap.style.cssText = "margin-top:1.25rem; display:flex; justify-content:center; gap:0.75rem; flex-wrap:wrap;";

    const pageUrl = window.location && window.location.href ? window.location.href : "";
    const text = `حسبت ${label} في منصة حيز وكانت النتيجة ${scoreValue} 🎯\n\nجرب حاسبة المعدل من هنا: ${pageUrl}`;

    const hasImage = imageData && typeof window.hayyizGenerateGpaShareImage === "function";
    if (hasImage) {
      const shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "btn btn-primary";
      shareBtn.textContent = "جارٍ تجهيز الصورة...";
      shareBtn.disabled = true;
      shareBtn.setAttribute("aria-label", "مشاركة صورة النتيجة مباشرة");

      const downloadBtn = document.createElement("button");
      downloadBtn.type = "button";
      downloadBtn.className = "btn btn-secondary";
      downloadBtn.textContent = "حفظ الصورة";
      downloadBtn.setAttribute("aria-label", "حفظ صورة النتيجة على الجهاز");

      // Prepare the file before the user taps Share. Calling navigator.share only
      // after an awaited canvas operation can lose the browser's transient activation.
      const imagePromise = window.hayyizGenerateGpaShareImage(imageData).then((blob) => ({
        blob,
        file: typeof File !== "undefined"
          ? new File([blob], "hayyiz-result.png", { type: "image/png" })
          : null
      }));

      let preparedImage = null;
      imagePromise.then((result) => {
        preparedImage = result;
        shareBtn.disabled = false;
        shareBtn.textContent = "مشاركة النتيجة";
      }).catch(() => {
        shareBtn.textContent = "تعذر تجهيز الصورة";
        downloadBtn.disabled = true;
      });

      shareBtn.addEventListener("click", () => {
        if (!preparedImage) return;
        const { blob, file } = preparedImage;
        let supportsFileShare = false;
        try {
          supportsFileShare = !!(
            file &&
            navigator.share &&
            navigator.canShare &&
            navigator.canShare({ files: [file] })
          );
        } catch (_) {
          supportsFileShare = false;
        }

        if (supportsFileShare) {
          // The prepared File is ready; invoke share synchronously from this click.
          navigator.share({
            files: [file],
            title: "نتيجتي — حيز"
          }).catch((error) => {
            if (!error || error.name !== "AbortError") {
              alert("تعذرت مشاركة الصورة من هذا المتصفح. يمكنك حفظها وإرفاقها يدوياً.");
            }
          });
          return;
        }

        downloadGpaShareImage(blob);
        alert("هذا المتصفح لا يدعم إرسال الصور مباشرة. حُفظت الصورة لتتمكن من إرفاقها في التطبيق.");
      });

      downloadBtn.addEventListener("click", () => {
        downloadBtn.disabled = true;
        const originalText = downloadBtn.textContent;
        downloadBtn.textContent = "جارٍ حفظ الصورة...";
        imagePromise.then(({ blob }) => {
          downloadGpaShareImage(blob);
        }).catch(() => {
          alert("تعذر إنشاء الصورة. حاول إعادة الحساب.");
        }).finally(() => {
          downloadBtn.disabled = false;
          downloadBtn.textContent = originalText;
        });
      });

      wrap.appendChild(shareBtn);
      wrap.appendChild(downloadBtn);
    } else {
      const shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "btn btn-primary";
      shareBtn.innerHTML = '<i class="fa-solid fa-share-nodes" aria-hidden="true"></i> شارك نتيجتك';
      shareBtn.addEventListener("click", () => {
        if (navigator.share) {
          navigator.share({ title: label + " — حيز", text: text, url: pageUrl })
            .catch(() => copyShareText(text));
        } else {
          copyShareText(text);
        }
      });
      wrap.appendChild(shareBtn);
    }

    container.appendChild(wrap);
  }

  function downloadGpaShareImage(blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "hayyiz-gpa-result.png";
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function copyShareText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        alert("تم نسخ النص! يمكنك مشاركته الآن.");
      }).catch(() => prompt("انسخ النص التالي:", text));
    } else {
      prompt("انسخ النص التالي:", text);
    }
  }

  // التشغيل التدريجي بعد تجهيز DOM
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEngine);
  } else {
    initEngine();
  }
})();
