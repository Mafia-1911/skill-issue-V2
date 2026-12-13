// Languages offered by the translation and typing trainers.
// `deepl` / `deeplTarget` are DeepL's codes (null when DeepL doesn't support it),
// `google` is Cloud Translation's code, `speech` is a BCP-47 tag for speech synthesis,
// and `accents` feeds the floating accent keyboard.

export interface Language {
  code: string;
  name: string;
  deepl: string | null;
  deeplTarget?: string;
  google: string;
  speech: string;
  accents: string[];
}

const chars = (s: string) => s.split(" ").filter(Boolean);

export const LANGUAGES: Language[] = [
  { code: "en", name: "English", deepl: "EN", deeplTarget: "EN-US", google: "en", speech: "en-US", accents: [] },
  {
    code: "fr",
    name: "French",
    deepl: "FR",
    google: "fr",
    speech: "fr-FR",
    accents: chars("é è ê ë à â æ ç î ï ô œ ù û ü ÿ « »"),
  },
  { code: "es", name: "Spanish", deepl: "ES", google: "es", speech: "es-ES", accents: chars("á é í ó ú ü ñ ¿ ¡") },
  { code: "de", name: "German", deepl: "DE", google: "de", speech: "de-DE", accents: chars("ä ö ü ß „ “") },
  { code: "it", name: "Italian", deepl: "IT", google: "it", speech: "it-IT", accents: chars("à è é ì ò ù") },
  {
    code: "pt",
    name: "Portuguese",
    deepl: "PT",
    deeplTarget: "PT-PT",
    google: "pt",
    speech: "pt-PT",
    accents: chars("á â ã à ç é ê í ó ô õ ú"),
  },
  { code: "nl", name: "Dutch", deepl: "NL", google: "nl", speech: "nl-NL", accents: chars("é ë ï ó ü") },
  { code: "tr", name: "Turkish", deepl: "TR", google: "tr", speech: "tr-TR", accents: chars("ç ğ ı İ ö ş ü") },
  { code: "pl", name: "Polish", deepl: "PL", google: "pl", speech: "pl-PL", accents: chars("ą ć ę ł ń ó ś ź ż") },
  { code: "ru", name: "Russian", deepl: "RU", google: "ru", speech: "ru-RU", accents: [] },
  { code: "ar", name: "Arabic", deepl: "AR", google: "ar", speech: "ar-SA", accents: [] },
  { code: "hi", name: "Hindi", deepl: null, google: "hi", speech: "hi-IN", accents: [] },
  { code: "bn", name: "Bengali", deepl: null, google: "bn", speech: "bn-BD", accents: [] },
  { code: "ja", name: "Japanese", deepl: "JA", google: "ja", speech: "ja-JP", accents: [] },
  { code: "ko", name: "Korean", deepl: "KO", google: "ko", speech: "ko-KR", accents: [] },
  { code: "zh", name: "Chinese (Simplified)", deepl: "ZH", deeplTarget: "ZH-HANS", google: "zh-CN", speech: "zh-CN", accents: [] },
];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [string, ...string[]];

export function languageByCode(code: string): Language | undefined {
  return LANGUAGES.find((l) => l.code === code);
}

export function languageName(code: string): string {
  return languageByCode(code)?.name ?? code.toUpperCase();
}

/** Programming languages the typing trainer can colour. */
export const CODE_LANGUAGES = [
  { code: "javascript", name: "JavaScript" },
  { code: "jsx", name: "React (JSX)" },
  { code: "typescript", name: "TypeScript" },
  { code: "html", name: "HTML" },
  { code: "css", name: "CSS" },
  { code: "plain", name: "Plain text" },
] as const;

export const CODE_LANGUAGE_CODES = CODE_LANGUAGES.map((l) => l.code) as unknown as [string, ...string[]];
