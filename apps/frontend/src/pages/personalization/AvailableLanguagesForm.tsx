import { useState } from 'react';
import { defineMessages, FormattedList, FormattedMessage, useIntl } from 'react-intl';
import { useQuery } from '@tanstack/react-query';

import type { BotAttributes } from '@customTypes/hub';

import { differingLocalLanguageName, languageOptionLabel, localLanguageNames } from '@helpers/languages';

import { fetchAbout } from '@services/AboutService';
import { updateBotAttributes } from '@services/HubService';

import { Select, SelectItem } from '@ui-components/input/SelectInput';
import CheckboxCard from '@ui-components/layout/CheckboxCard';
import FieldHeading from '@ui-components/layout/FieldHeading';
import Icon from '@ui-components/layout/Icon';
import RadioCard from '@ui-components/layout/RadioCard';

import styles from './AvailableLanguagesForm.module.css';
import LanguageName from './LanguageName';
import personalizationStyles from './Personalization.module.css';
import PersonalizationFormFooter from './PersonalizationFormFooter';
import { personalizationFormMessages } from './personalizationFormMessages';
import { personalizationMessages } from './personalizationSections';

const messages = defineMessages({
  chosenLanguages: {
    id: 'global.availableLanguagesChosen',
    defaultMessage: 'Languages your chatbot responds in',
    description: 'Accessible name for the group of languages an admin picks for the chatbot to respond in, on the available languages setting',
  },
  defaultLanguage: {
    id: 'global.defaultLanguage',
    defaultMessage: 'Default language',
    description: 'Reusable label for the language the chatbot uses by default',
  },
});

type AvailableLanguagesFormProps = {
  hubId: number | string | null;
  currentBotAttributes?: BotAttributes;
  hasSavedValue?: boolean;
  onSuccess?: () => void;
  onError?: () => void;
  onCancel?: () => void;
};

// 'most' is saved as no supported languages: the chatbot then responds in whatever language the end-user writes in
type LanguageMode = 'most' | 'chosen';

const AvailableLanguagesForm = ({
  hubId,
  currentBotAttributes = {},
  hasSavedValue = false,
  onSuccess,
  onError,
  onCancel,
}: AvailableLanguagesFormProps) => {
  const intl = useIntl();

  const { data: aboutData } = useQuery({
    queryKey: ['/about'],
    queryFn: fetchAbout,
  });

  const languageOptions = aboutData?.languages || [];

  // Without a choice the chatbot responds in all languages, so there is then nothing to remove
  const canRemove = hasSavedValue && Boolean(currentBotAttributes.default_language || currentBotAttributes.supported_languages);

  const existingSupportedLanguages = currentBotAttributes.supported_languages || [];
  const savedMode: LanguageMode = hasSavedValue && existingSupportedLanguages.length > 0 ? 'chosen' : 'most';
  const savedDefaultLanguage = hasSavedValue ? currentBotAttributes.default_language || 'en' : 'en';
  const savedChosenLanguages = savedMode === 'chosen' ? existingSupportedLanguages : [savedDefaultLanguage];

  const [mode, setMode] = useState<LanguageMode>(savedMode);
  const [chosenLanguages, setChosenLanguages] = useState<string[]>(savedChosenLanguages);
  const [defaultLanguage, setDefaultLanguage] = useState(savedDefaultLanguage);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleModeChange = (newMode: LanguageMode) => {
    setMode(newMode);
    // Restricting starts from the default language, so the default is always one the chatbot responds in
    if (newMode === 'chosen' && !chosenLanguages.includes(defaultLanguage)) {
      setChosenLanguages([...chosenLanguages, defaultLanguage]);
    }
  };

  const handleLanguageToggle = (code: string) => {
    if (!chosenLanguages.includes(code)) {
      setChosenLanguages([...chosenLanguages, code]);
      return;
    }

    const remaining = chosenLanguages.filter(language => language !== code);
    setChosenLanguages(remaining);
    if (code === defaultLanguage) {
      setDefaultLanguage(remaining[0]);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);

    try {
      await updateBotAttributes(hubId!, {
        ...currentBotAttributes,
        default_language: defaultLanguage,
        supported_languages: mode === 'most' ? [] : chosenLanguages,
      });
      onSuccess?.();
    } catch {
      onError?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDirty = mode !== savedMode
    || defaultLanguage !== savedDefaultLanguage
    || (mode === 'chosen' && (
      chosenLanguages.length !== savedChosenLanguages.length
      || chosenLanguages.some(code => !savedChosenLanguages.includes(code))
    ));

  // Editing existing languages, cancelling means going back to what was saved
  const handleCancel = () => {
    if (hasSavedValue) {
      setMode(savedMode);
      setChosenLanguages(savedChosenLanguages);
      setDefaultLanguage(savedDefaultLanguage);
    } else {
      onCancel?.();
    }
  };

  const handleDelete = async () => {
    setIsSubmitting(true);

    const updatedAttributes: BotAttributes = { ...currentBotAttributes };
    delete updatedAttributes.default_language;
    delete updatedAttributes.supported_languages;

    try {
      await updateBotAttributes(hubId!, updatedAttributes);
      onSuccess?.();
    } catch {
      onError?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  // The default has to be a language the chatbot responds in
  const defaultLanguageOptions = mode === 'most'
    ? languageOptions
    : languageOptions.filter(language => chosenLanguages.includes(language.code));

  return (
      <div className={personalizationStyles.personalizationFormWrapper}>
        {/* The page heading says what the field is, so the visible heading is the instruction. The group is still named for the field */}
        <fieldset aria-label={intl.formatMessage(personalizationMessages.availableLanguages)} className={personalizationStyles.fieldGroup}>
          <FieldHeading
            label={
              <FormattedMessage
                id="global.availableLanguagesModeHeading"
                defaultMessage="Choose which languages your chatbot responds in."
                description="Instruction above the choice between the chatbot responding in most languages or only in the ones the admin picks, on the available languages setting"
              />
            }
          />
          <div className={styles.options}>
            <RadioCard
              id="languages-most"
              name="language-mode"
              size="large"
              title={
                <FormattedMessage
                  id="global.availableLanguagesMost"
                  defaultMessage="Most languages"
                  description="Option on the available languages setting for the chatbot to respond in whatever language the end-user writes in, which works for most languages but not all"
                />
              }
              description={
                <>
                  <span className={styles.paragraph}>
                    <FormattedMessage
                      id="global.availableLanguagesMostDescription"
                      defaultMessage="Your chatbot tries to respond in the language each end-user writes in."
                      description="Explains the most languages option on the available languages setting"
                    />
                    {languageOptions.length > 0 &&
                      <>
                        {' '}
                        <FormattedMessage
                          id="global.availableLanguagesReliable"
                          defaultMessage="Its answers are most reliable in {languages}."
                          description="Says which languages the chatbot’s answers are most reliable in. {languages} is a list of language names, such as: English, French, and Spanish"
                          values={{ languages: <FormattedList key="languages" type="conjunction" value={localLanguageNames(languageOptions, intl.locale)} /> }}
                        />
                      </>
                    }
                  </span>
                  <span className={styles.paragraph}>
                    <FormattedMessage
                      id="global.availableLanguagesCaveat"
                      defaultMessage="In less common languages and dialects, its answers can be less accurate, and it may respond in a related language or in your default language instead."
                      description="Warns that the chatbot’s answers in less common languages and dialects can be less accurate, or come in another language"
                    />
                  </span>
                </>
              }
              selected={mode === 'most'}
              value="most"
              onChange={() => handleModeChange('most')}
            />
            <RadioCard
              id="languages-chosen"
              name="language-mode"
              size="large"
              title={
                <FormattedMessage
                  id="global.availableLanguagesOnlyChosen"
                  defaultMessage="Only languages you choose"
                  description="Option on the available languages setting for the chatbot to respond only in the languages the admin picks"
                />
              }
              description={
                <FormattedMessage
                  id="global.unsupportedLanguageDescription"
                  defaultMessage="If an end-user sends a message in an unsupported language, your chatbot will tell them so in that language."
                  description="Description for what happens when a user chats with the bot using an unsupported language"
                />
              }
              selected={mode === 'chosen'}
              value="chosen"
              onChange={() => handleModeChange('chosen')}
            >
              {/* Inside the card, so the languages read as part of this choice */}
              {mode === 'chosen' &&
                <fieldset aria-label={intl.formatMessage(messages.chosenLanguages)} className={personalizationStyles.fieldGroup}>
                  <div className={styles.languageOptions}>
                    {languageOptions.map(language => {
                      const isChosen = chosenLanguages.includes(language.code);
                      const localName = differingLocalLanguageName(language, intl.locale);

                      return (
                        <CheckboxCard
                          key={language.code}
                          // The chatbot has to respond in at least one language
                          disabled={isChosen && chosenLanguages.length === 1}
                          id={`language-${language.code}`}
                          title={localName ?
                            <FormattedMessage
                              id="global.languageNameWithLocalName"
                              defaultMessage="{ownName} ({localName})"
                              description="A language’s own name followed by what the reader calls it, in a list of languages to pick from. Example: Español (Spanish)"
                              values={{ ownName: <LanguageName key="ownName" language={language} />, localName }}
                            /> :
                            <LanguageName language={language} />
                          }
                          selected={isChosen}
                          value={language.code}
                          onChange={() => handleLanguageToggle(language.code)}
                        />
                      );
                    })}
                  </div>
                </fieldset>
              }
            </RadioCard>
          </div>
        </fieldset>

        {/* With a single language chosen, it is the default */}
        {(mode === 'most' || chosenLanguages.length > 1) &&
          <Select
            id="default-language"
            // The label isn't tied to the select's trigger, so the trigger is named on its own
            aria-label={intl.formatMessage(messages.defaultLanguage)}
            label={
              <FormattedMessage
                id="global.defaultLanguage"
                defaultMessage="Default language"
                description="Reusable label for the language the chatbot uses by default"
              />
            }
            helpContent={
              <FormattedMessage
                id="global.defaultLanguageDescription"
                defaultMessage="Your chatbot starts conversations and writes summaries in this language. It also responds in it when it can’t detect which language an end-user wrote in."
                description="Explains what the chatbot’s default language is used for, under the default language field on the available languages setting"
              />
            }
            size="large"
            value={defaultLanguage}
            onValueChange={setDefaultLanguage}
          >
            {defaultLanguageOptions.map(language => (
              <SelectItem key={language.code} value={language.code}>{languageOptionLabel(language, intl)}</SelectItem>
            ))}
          </Select>
        }

        <PersonalizationFormFooter
          saveLabel={intl.formatMessage(hasSavedValue ? personalizationFormMessages.availableLanguagesSave : personalizationFormMessages.availableLanguagesAdd)}
          canSave={!hasSavedValue || isDirty}
          isSubmitting={isSubmitting}
          onSave={handleSubmit}
          secondaryAction={hasSavedValue ? 'discard' : 'cancel'}
          showSecondary={!hasSavedValue || isDirty}
          onSecondary={handleCancel}
          remove={canRemove ? {
            title: intl.formatMessage(personalizationFormMessages.removeTitle),
            titleContext: (
              <>
                <Icon id="globe" aria-hidden />
                <FormattedMessage
                  id="global.availableLanguagesLabel"
                  defaultMessage="Available languages"
                  description="Label for available languages personalization setting"
                  tagName="strong"
                />
              </>
            ),
            body: (
            <>
              <FormattedMessage
                id="global.confirmDeleteLanguagesMessage"
                defaultMessage="Are you sure you want to <strong>remove</strong> the available languages personalization?"
                description="Message for confirmation dialog before removing languages setting"
                tagName="p"
                values={{
                  strong: msg => <strong key="strong">{msg}</strong>,
                }}
              />
              <FormattedMessage
                id="global.confirmDeleteLanguagesMostInfo"
                defaultMessage="Your chatbot will <strong>respond in most languages</strong> and start conversations in English."
                description="Info in the confirmation dialog before removing the available languages setting, saying what the chatbot does afterward"
                tagName="p"
                values={{
                  strong: msg => <strong key="strong">{msg}</strong>,
                }}
              />
            </>
            ),
            confirmLabel: intl.formatMessage(personalizationFormMessages.removeConfirm),
            onConfirm: handleDelete,
          } : undefined}
        />
      </div>
  );
};

export default AvailableLanguagesForm;
