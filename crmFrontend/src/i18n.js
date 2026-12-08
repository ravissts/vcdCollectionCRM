
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enTranslation from "./locales/en/translation.json";
import jaTranslation from "./locales/ja/translation.json";

const languageKey = "language";
const supportedLngs = ["en", "ja"];
const savedLanguage = globalThis.localStorage?.getItem(languageKey);

i18n.on("languageChanged", (language) => {
  globalThis.localStorage?.setItem(languageKey, language);
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
    document.title = i18n.t("app.name");
  }
});

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        translation: enTranslation,
      },
      ja: {
        translation: jaTranslation,
      },
    },
    supportedLngs,
    lng: supportedLngs.includes(savedLanguage) ? savedLanguage : "en",
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
