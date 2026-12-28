import type { LanguageMode, ResolvedLanguage } from '../src/types';

export function resolveLanguage(
  mode: LanguageMode | undefined,
  _systemLocale = ''
): ResolvedLanguage {
  if (mode === 'id-ID' || mode === 'en-US' || mode === 'zh-CN') {
    return mode;
  }
  return 'id-ID';
}

export function tr(lang: ResolvedLanguage, idText: string, enText: string): string {
  return lang === 'en-US' ? enText : idText;
}
