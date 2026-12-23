import type { common as en } from "../en/common";
import { words } from "./words";

export const common: typeof en = {
    appName: "StaffTrack",
    appDescription: "الجداول والمهام والحضور والتغطية لفروع StaffTrack.",
    somethingWentWrong: "حدث خطأ ما.",
    loading: "جارٍ التحميل",
    pageLoading: words.loading,
    close: "إغلاق",
    cancel: "إلغاء",
    save: "حفظ",
    edit: "تعديل",
    delete: "حذف",
    today: "اليوم",
    tomorrow: "غدًا",
    allBranches: "كل الفروع",
    noBranch: "لا يوجد فرع",
    languageName: "العربية",
    inEnglish: (label) => `${label} (بالإنجليزية)`,
    inArabic: (label) => `${label} (بالعربية)`,
    listSeparator: "، ",
    photoUnavailable: {
        title: "الصورة غير متاحة",
        description: "حُذفت هذه الصورة، أو لم تعد لديك صلاحية لرؤيتها. أغلق علامة التبويب هذه للعودة.",
    },
    backToStart: "الذهاب إلى الصفحة الرئيسية",
    notFound: {
        title: "الصفحة غير موجودة",
        description: "هذه الصفحة غير موجودة، أو أن الرابط قديم.",
    },
    pageError: {
        title: "حدث خطأ ما",
        description: "تعذّر عرض هذه الصفحة. حاول مرة أخرى، أو اذهب إلى الصفحة الرئيسية.",
        retry: "إعادة المحاولة",
    },
    sessionUnavailable: {
        title: "تعذّر الوصول إلى الخادم",
        description: "ما زلت مسجّل الدخول، لكن الخادم لا يستجيب الآن. حاول مرة أخرى بعد قليل.",
    },
    pagination: {
        label: "الصفحات",
        previous: "السابق",
        next: "التالي",
        pageOf: (page, pages) => `صفحة ${page} من ${pages}`,
        pastTheEnd: "هذه الصفحة بعد نهاية القائمة.",
        backToFirst: "العودة إلى الصفحة 1",
    },
    discardChanges: {
        title: "تجاهل التغييرات؟",
        description: "ما أدخلته هنا لم يُحفظ وسيضيع.",
        keepEditing: "متابعة التعديل",
        discard: "تجاهل",
    },
};
