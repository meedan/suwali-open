import type { LanguageOption } from '@services/AboutService';

import { isRTL } from '@components/LanguageProvider';

// A language's own name, which is in that language rather than the interface's, so screen readers pronounce it and
// Arabic keeps its direction
const LanguageName = ({ language }: { language: LanguageOption }) => (
  <span dir={isRTL(language.code) ? 'rtl' : 'ltr'} lang={language.code}>{language.name}</span>
);

export default LanguageName;
