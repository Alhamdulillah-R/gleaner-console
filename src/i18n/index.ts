import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { en } from './en'
import { zh } from './zh'

const languageKey = 'gleaner.language'

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    zh: { translation: zh },
  },
  lng: localStorage.getItem(languageKey) === 'zh' ? 'zh' : 'en',
  interpolation: { escapeValue: false },
})

/**
 * 切换界面语言并记住选择。
 */
export function setLanguage(language: 'en' | 'zh') {
  localStorage.setItem(languageKey, language)
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'
  i18n.changeLanguage(language)
}

export default i18n
