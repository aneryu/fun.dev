import { detectLocale } from "./locale.js";

const UI_TEXT = {
  zh: {
    intro: "做点好玩的东西。",
    openStudio: "Studio ↗",
    ariaHero: "项目介绍",
    ariaPosterStage: "小黄鸭海报",
    ariaPoster: "小黄鸭静态插画",
  },
  en: {
    intro: "Things I make for fun.",
    openStudio: "Studio ↗",
    ariaHero: "Identity",
    ariaPosterStage: "Rubber duck poster",
    ariaPoster: "Rubber duck illustration",
  },
};

const urlParams = new URLSearchParams(window.location.search);
const studioLink = document.querySelector("#open-studio-link");
if (studioLink && urlParams.has("lang")) {
  studioLink.href = `/studio?lang=${encodeURIComponent(urlParams.get("lang"))}`;
}

function applyLocale() {
  const locale = detectLocale();
  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  const t = UI_TEXT[locale];
  for (const el of document.querySelectorAll("[data-i18n]")) {
    const key = el.dataset.i18n;
    if (t[key]) el.textContent = t[key];
  }
  for (const el of document.querySelectorAll("[data-i18n-aria]")) {
    const key = el.dataset.i18nAria;
    if (t[key]) el.setAttribute("aria-label", t[key]);
  }
}

window.addEventListener("languagechange", applyLocale);
applyLocale();
