import { defineMessages, type IntlShape } from 'react-intl';

import type { LanguageOption } from '@services/AboutService';

const messages = defineMessages({
  languageNameWithLocalName: {
    id: 'global.languageNameWithLocalName',
    defaultMessage: '{ownName} ({localName})',
    description: 'A language’s own name followed by what the reader calls it, in a list of languages to pick from. Example: Español (Spanish)',
  },
});

// A language as the reader calls it, for prose such as "most reliable in French and Spanish". Pickers keep the
// language's own name (from /about), so each speaker recognizes theirs whatever the interface language is
export const localLanguageName = (language: LanguageOption, locale: string): string => {
  try {
    return new Intl.DisplayNames([locale], { type: 'language', fallback: 'none' }).of(language.code) ?? language.name;
  } catch {
    return language.name;
  }
};

// The names for a list in a sentence: in the reader's language, and in its alphabetical order
export const localLanguageNames = (languages: LanguageOption[], locale: string): string[] =>
  languages
    .map(language => localLanguageName(language, locale))
    .sort((a, b) => a.localeCompare(b, locale));

// The reader's name for a language when it isn't the language's own, such as "Hindi" for हिन्दी in English, to show
// after it. Differences of case or accents alone don't count: "français" adds nothing to "Français"
export const differingLocalLanguageName = (language: LanguageOption, locale: string): string | undefined => {
  const localName = localLanguageName(language, locale);
  return localName.localeCompare(language.name, locale, { sensitivity: 'base' }) === 0 ? undefined : localName;
};

// A language in a select, as plain text since its options can't hold markup: its own name, then the reader's name for
// it when that differs, such as "Español (Spanish)"
export const languageOptionLabel = (language: LanguageOption, intl: IntlShape): string => {
  const localName = differingLocalLanguageName(language, intl.locale);
  return localName ? intl.formatMessage(messages.languageNameWithLocalName, { ownName: language.name, localName }) : language.name;
};
