/**
 * The languages whose words are not written yet. Everything the app says is written in English and German first; a language
 * named here reads English wherever its own word is missing, and the tests let it. Taking its name out of this list makes
 * every missing word of it an error: that is how a language is finished.
 */
export const OPEN_LANGUAGES: readonly string[] = ["fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"];
