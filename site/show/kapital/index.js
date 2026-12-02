// The Capital series, in order. While episodes are being written, one that fails to load is left
// out instead of taking the others down with it.
const files = ["ep00", "ep01", "ep02", "ep03", "ep04", "ep05", "ep06", "ep07", "ep08", "ep09", "ep10", "ep11", "ep12", "ep13", "ep14"];
const loaded = await Promise.allSettled(files.map((f) => import(`./${f}.js`)));
loaded.forEach((r, i) => { if (r.status === "rejected") console.error(`kapital/${files[i]}.js did not load: ${r.reason && r.reason.message}`); });
export const KAPITAL = loaded.filter((r) => r.status === "fulfilled").map((r) => r.value.default);
