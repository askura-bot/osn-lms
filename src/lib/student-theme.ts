export const STUDENT_THEME_STORAGE_KEY = "osn-lms-student-theme";
export const STUDENT_THEME_ATTRIBUTE = "data-student-theme";

export type StudentTheme = "dark" | "light";

// Dijalankan inline di <head> sebelum paint agar tema tidak berkedip saat refresh.
// Hanya menulis atribut pada <html>; CSS student theme di-scope ke .student-theme
// sehingga halaman non-siswa (termasuk /admin/*) tidak terpengaruh.
export const STUDENT_THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  STUDENT_THEME_STORAGE_KEY,
)};var a=${JSON.stringify(
  STUDENT_THEME_ATTRIBUTE,
)};var s=null;try{s=window.localStorage.getItem(k);}catch(e){}var t=(s==="dark"||s==="light")?s:((window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light");document.documentElement.setAttribute(a,t);}catch(e){document.documentElement.setAttribute(${JSON.stringify(
  STUDENT_THEME_ATTRIBUTE,
)},"dark");}})();`;
