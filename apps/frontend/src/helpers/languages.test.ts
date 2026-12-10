import { createIntl } from 'react-intl';
import { describe, expect, it } from 'vitest';

import { differingLocalLanguageName, languageOptionLabel, localLanguageName, localLanguageNames } from './languages';

const languages = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
];

describe('localLanguageName', () => {
  it('names a language in the reader’s language', () => {
    expect(localLanguageName({ code: 'es', name: 'Español' }, 'en')).toBe('Spanish');
    expect(localLanguageName({ code: 'en', name: 'English' }, 'fr')).toBe('anglais');
  });

  it('falls back to the language’s own name for a code it doesn’t know', () => {
    expect(localLanguageName({ code: 'zz', name: 'Zed' }, 'en')).toBe('Zed');
  });
});

describe('localLanguageNames', () => {
  it('names the languages in the reader’s language, in its alphabetical order', () => {
    expect(localLanguageNames(languages, 'en')).toEqual(['English', 'French', 'Hindi', 'Spanish']);
    expect(localLanguageNames(languages, 'fr')).toEqual(['anglais', 'espagnol', 'français', 'hindi']);
  });
});

describe('differingLocalLanguageName', () => {
  it('is the reader’s name when it differs from the language’s own', () => {
    expect(differingLocalLanguageName({ code: 'hi', name: 'हिन्दी' }, 'en')).toBe('Hindi');
  });

  it('is nothing when the names match, ignoring case and accents', () => {
    expect(differingLocalLanguageName({ code: 'en', name: 'English' }, 'en')).toBeUndefined();
    expect(differingLocalLanguageName({ code: 'fr', name: 'Français' }, 'fr')).toBeUndefined();
  });
});

describe('languageOptionLabel', () => {
  const intlFor = (locale: string) => createIntl({ locale, messages: {} });

  it('follows the language’s own name with the reader’s when that differs', () => {
    expect(languageOptionLabel({ code: 'es', name: 'Español' }, intlFor('en'))).toBe('Español (Spanish)');
  });

  it('is only the language’s own name when the reader calls it the same', () => {
    expect(languageOptionLabel({ code: 'en', name: 'English' }, intlFor('en'))).toBe('English');
  });
});
