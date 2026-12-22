import { TRANSLATIONS, type TranslationDictionary } from '../data/translations';
import type { Language } from '../types';

export function getTranslations(language: Language): TranslationDictionary {
  return TRANSLATIONS[language] ?? TRANSLATIONS.en;
}
