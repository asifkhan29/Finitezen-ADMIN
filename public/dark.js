// Dark mode, if it was chosen on this browser, before anything is drawn. A file
// of its own because the page allows no script written into it (vercel.json).
try { if (localStorage.getItem("fz_dark") === "1") document.documentElement.classList.add("dark"); } catch (e) {}
