import { I18nConfig } from '@ibid/services';
import { EN_TRANSLATIONS } from './i18n/en';
import { PT_TRANSLATIONS } from './i18n/pt';

export const PAPIKAPI_I18N_CONFIG: I18nConfig = {
  translations: {
    pt: PT_TRANSLATIONS,
    en: EN_TRANSLATIONS,
  },
  defaultLanguage: 'pt',
  localeByLanguage: { pt: 'pt-PT', en: 'en-US' },
};
