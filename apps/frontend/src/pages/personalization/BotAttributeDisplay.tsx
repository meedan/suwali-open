import clsx from 'clsx';
import { defineMessages, FormattedList, FormattedMessage, useIntl } from 'react-intl';
import { useQuery } from '@tanstack/react-query';

import type { Tone } from '@customTypes/hub';

import { localLanguageName, localLanguageNames } from '@helpers/languages';
import { getPersonalizationIcon } from "@helpers/source";
import { toneDescriptions, toneLabels } from '@helpers/tone';

import { fetchAbout } from '@services/AboutService';

import Icon from '@ui-components/layout/Icon';
import ParsedText from '@ui-components/layout/ParsedText';

import LanguageName from './LanguageName';
import styles from './Personalization.module.css';

const languagesMessages = defineMessages({
  defaultLanguageItem: {
    id: 'global.defaultLanguageItem',
    defaultMessage: '<strong>{language}</strong> (default)',
    description: 'A language in the list of languages the chatbot responds in, marked as the default one',
  },
});

type BotAttributeDisplayProps =
  | { type: 'name' | 'description' | 'tone'; value: string }
  // No languages means the end-user's language
  | { type: 'languages'; languages: string[]; defaultLanguage?: string };

const BotAttributeDisplay = (props: BotAttributeDisplayProps) => {
  const { type } = props;
  const intl = useIntl();

  const { data: aboutData } = useQuery({
    queryKey: ['/about'],
    queryFn: fetchAbout,
    enabled: type === 'languages',
  });

  const languageOption = (code: string) => aboutData?.languages?.find(language => language.code === code) ?? { code, name: code };

  const isTone = (toneValue: string): toneValue is Tone => toneValue in toneLabels;

  const renderContent = () => {
    if (props.type === 'languages') {
      // English is the default until another is chosen
      const defaultLanguage = props.defaultLanguage || 'en';

      // No languages saved means the chatbot responds in the end-user's language, not only in the ones listed in /about
      if (props.languages.length === 0) {
        return (
          <>
            <FormattedMessage
              id="global.availableLanguagesMostSummary"
              defaultMessage="Your chatbot responds in most languages."
              description="Summary of the available languages setting when the chatbot responds in whatever language the end-user writes in"
              tagName="h3"
            />
            <FormattedMessage
              id="global.availableLanguagesMostDefaultSummary"
              defaultMessage="It starts conversations in <strong>{language}</strong>."
              description="Under the summary of the available languages setting, the chatbot’s default language. Example: It starts conversations in English."
              tagName="p"
              values={{ language: localLanguageName(languageOption(defaultLanguage), intl.locale), strong: msg => <strong key="strong">{msg}</strong> }}
            />
            {aboutData?.languages?.length ?
              <FormattedMessage
                id="global.availableLanguagesReliable"
                defaultMessage="Its answers are most reliable in {languages}."
                description="Says which languages the chatbot’s answers are most reliable in. {languages} is a list of language names, such as: English, French, and Spanish"
                tagName="p"
                values={{ languages: <FormattedList key="languages" type="conjunction" value={localLanguageNames(aboutData.languages, intl.locale)} /> }}
              /> :
              null
            }
            <FormattedMessage
              id="global.availableLanguagesCaveat"
              defaultMessage="In less common languages and dialects, its answers can be less accurate, and it may respond in a related language or in your default language instead."
              description="Warns that the chatbot’s answers in less common languages and dialects can be less accurate, or come in another language"
              tagName="p"
            />
          </>
        );
      }

      return (
        <>
          <FormattedMessage
            id="global.availableLanguagesOnlySummary"
            defaultMessage="Your chatbot responds only in these languages:"
            description="Summary of the available languages setting when the chatbot is limited to some languages, followed by a list of them"
            tagName="h3"
          />
          <ul className={styles.bulletList}>
            {props.languages.map(code => (
              <li key={code}>
                {code === defaultLanguage
                  ? <FormattedMessage {...languagesMessages.defaultLanguageItem} values={{ language: <LanguageName key="language" language={languageOption(code)} />, strong: msg => <strong key="strong">{msg}</strong> }} />
                  : <strong><LanguageName language={languageOption(code)} /></strong>
                }
              </li>
            ))}
          </ul>
        </>
      );
    }

    if (props.type === 'tone') {
      return (
        <>
          <h3>{isTone(props.value) ? intl.formatMessage(toneLabels[props.value]) : props.value}</h3>
          {isTone(props.value) && <FormattedMessage {...toneDescriptions[props.value]} tagName="p" />}
        </>
      );
    }

    return <h3><ParsedText text={props.value} /></h3>;
  };

  return (
    <div className={styles.personalizationCard}>
      <div className={clsx(styles.listPersonalizationItem, styles.listPersonalizationReadOnlyItem)}>
        <div className={styles.personalizationIconWrapper}>
          <Icon id={getPersonalizationIcon(type)} aria-hidden />
        </div>
        <div className={styles.listPersonalizationContentWrapper}>
          {renderContent()}
        </div>
      </div>
    </div>
  );
};

export default BotAttributeDisplay;
