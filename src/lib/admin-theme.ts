export const ADMIN_THEME_STORAGE_KEY = "osn-lms-admin-theme";
export const ADMIN_THEME_ATTRIBUTE = "data-admin-theme";

export type AdminTheme = "dark" | "light";

// Dijalankan inline di <head> sebelum paint agar tema admin tidak berkedip saat
// refresh. Hanya menulis atribut pada <html>; CSS admin di-scope ke .admin-theme
// sehingga halaman non-admin (termasuk /student/*, /login, /register) tidak
// terpengaruh.
export const ADMIN_THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  ADMIN_THEME_STORAGE_KEY,
)};var a=${JSON.stringify(
  ADMIN_THEME_ATTRIBUTE,
)};var s=null;try{s=window.localStorage.getItem(k);}catch(e){}var t=(s==="dark"||s==="light")?s:((window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light");document.documentElement.setAttribute(a,t);}catch(e){document.documentElement.setAttribute(${JSON.stringify(
  ADMIN_THEME_ATTRIBUTE,
)},"light");}})();`;
