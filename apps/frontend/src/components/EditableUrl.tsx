import { useCallback, useEffect, useRef, useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { normalizeUrl } from '@helpers/forms';

import { useToast } from '@hooks/useToast';

import Button from '@ui-components/input/Button';
import UrlInput from '@ui-components/input/UrlInput';
import CharacterCount from '@ui-components/layout/CharacterCount';
import Icon from '@ui-components/layout/Icon';
import Tooltip from '@ui-components/layout/Tooltip';

import styles from './EditableUrl.module.css';

const messages = defineMessages({
  editLabel: {
    id: 'editableUrl.edit',
    defaultMessage: 'Edit URL',
    description: 'Accessible label of the button that starts editing a saved URL',
  },
  inputLabel: {
    id: 'editableUrl.inputLabel',
    defaultMessage: 'URL',
    description: 'Accessible label of the field where a URL is edited',
  },
  saveSuccess: {
    id: 'editableUrl.saveSuccess',
    defaultMessage: 'URL saved',
    description: 'Toast message when a URL has been saved',
  },
  saveError: {
    id: 'editableUrl.saveError',
    defaultMessage: 'We couldn’t save the URL. Please try again.',
    description: 'Toast message when saving a URL fails',
  },
  placeholder: {
    id: 'editableUrl.placeholder',
    defaultMessage: 'Example: https://www.your-site.com/your-document',
    description: 'Placeholder text for a URL editing input',
  }
});

type EditableUrlProps = {
  value: string | null;
  onSave: (url: string) => Promise<void>;
  addLabel: React.ReactNode;
  addHelp: React.ReactNode;
  editHelp: React.ReactNode;
  maxLength?: number;
};

const EditableUrl = ({ value, onSave, addLabel, addHelp, editHelp, maxLength }: EditableUrlProps) => {
  const intl = useIntl();
  const { toast } = useToast();

  const saved = value ?? '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const normalized = draft.trim() === '' ? '' : normalizeUrl(draft);
  const tooLong = maxLength !== undefined && normalized !== null && normalized.length > maxLength;
  const canSave = !saving && normalized !== null && normalized !== saved && !tooLong;

  const startEditing = () => {
    setDraft(saved);
    setEditing(true);
  };

  const cancel = useCallback(() => setEditing(false), []);

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave(normalized);
      setEditing(false);
      toast('success', intl.formatMessage(messages.saveSuccess));
    } catch {
      toast('error', intl.formatMessage(messages.saveError));
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!editing || saving) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) cancel();
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [editing, saving, cancel]);

  if (editing) {
    return (
      <div ref={wrapperRef} className={styles.editing}>
        <UrlInput
          className={styles.editInput}
          value={draft}
          onChange={setDraft}
          error={tooLong && <CharacterCount count={normalized.length} max={maxLength} />}
          placeholder={intl.formatMessage(messages.placeholder)}
          inputProps={{
            'aria-label': intl.formatMessage(messages.inputLabel),
            autoFocus: true,
            onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
              if (e.key === 'Enter') save();
              if (e.key === 'Escape' && !saving) cancel();
            },
          }}
        />
        <div className={styles.editActions}>
          <Button
            disabled={saving}
            label={
              <FormattedMessage
                id="global.cancel"
                defaultMessage="Cancel"
                description="Reusable label for cancel buttons"
              />
            }
            themeMode
            size="small"
            variant="text"
            onClick={cancel}
          />
          <Button
            disabled={!canSave}
            label={
              <FormattedMessage
                id="editableUrl.setUrl"
                defaultMessage="Set URL"
                description="Button that saves a URL."
              />
            }
            size="small"
            onClick={save}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.display}>
      {saved ? (
        <>
          <a target="_blank" href={saved} title={saved} rel="noopener noreferrer" dir="ltr">
            {saved}
          </a>
          <Tooltip content={editHelp}>
            <Button
              aria-label={intl.formatMessage(messages.editLabel)}
              iconLeft={<Icon id="pencil" aria-hidden />}
              onClick={startEditing}
              size="small"
              themeMode
              variant="filled"
            />
          </Tooltip>
        </>
      ) : (
        <Tooltip content={addHelp}>
          <Button
            className={styles.emptyButton}
            label={addLabel}
            onClick={startEditing}
            size="medium"
            themeMode
            variant="text"
          />
        </Tooltip>
      )}
    </div>
  );
};

export default EditableUrl;
