import { useState } from 'react';
import { defineMessages, FormattedDate, FormattedMessage, useIntl } from 'react-intl';

import { toDateInputValue } from '@helpers/dates';

import { useToast } from '@hooks/useToast';

import Button from '@ui-components/input/Button';
import TextInput from '@ui-components/input/TextInput';
import EmptyState from "@ui-components/layout/EmptyState";
import Icon from '@ui-components/layout/Icon';

import styles from './DocumentPublishedAtField.module.css';
import PreviewDetails from './PreviewDetails';

const messages = defineMessages({
  inputLabel: {
    id: 'documentPublishedAtField.inputLabel',
    defaultMessage: 'Publication date',
    description: 'Accessible label of the field where the publication date of a document is edited',
  },
  saveSuccess: {
    id: 'documentPublishedAtField.saveSuccess',
    defaultMessage: 'Publication date saved',
    description: 'Toast message when the publication date of a document has been saved',
  },
  saveError: {
    id: 'documentPublishedAtField.saveError',
    defaultMessage: 'We couldn’t save the publication date. Please try again.',
    description: 'Toast message when saving the publication date of a document fails',
  },
});

type DocumentPublishedAtFieldProps = {
  value: string | null;
  // Takes a YYYY-MM-DD date; rejects when it could not be saved, which keeps the field open for another try
  onSave: (date: string) => Promise<void>;
};

const DocumentPublishedAtField = ({ value, onSave }: DocumentPublishedAtFieldProps) => {
  const intl = useIntl();
  const { toast } = useToast();

  const [savedAt, setSavedAt] = useState(value);
  const saved = savedAt ? toDateInputValue(savedAt) : '';
  const hasTime = savedAt !== null && new Date(savedAt).getTime() !== new Date(saved).getTime();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);

  const now = new Date();
  // The editor's own today, so the day they are in can be picked even where it is already tomorrow in UTC
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  // The picker's max can still be typed past in some browsers
  const canSave = !saving && draft !== '' && draft !== saved && draft <= today;

  const startEditing = () => {
    setDraft(saved);
    setEditing(true);
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave(draft);
      setSavedAt(draft);
      setEditing(false);
      toast('success', intl.formatMessage(messages.saveSuccess));
    } catch {
      toast('error', intl.formatMessage(messages.saveError));
    } finally {
      setSaving(false);
    }
  };

  const editButton = !editing && (
    <Button
      iconLeft={<Icon aria-hidden id="pencil" />}
      label={
        <FormattedMessage
          id="global.edit"
          defaultMessage="Edit"
          description="Generic label for Edit action"
        />
      }
      size="small"
      themeMode
      onClick={startEditing}
    />
  );

  return (
    <PreviewDetails.Field
      label={
        <FormattedMessage
          id="previewDetails.documentPublished"
          defaultMessage="Published"
          description="Label for when an item was published at its source"
        />
      }
      // Beside the date when there is one, and beside the label like a section's when there is none
      action={savedAt && editButton}
      headingAction={!savedAt && editButton}
    >
      {editing ? (
        <div className={styles.editing}>
          <TextInput
            className={styles.editInput}
            type="date"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void save();
              if (e.key === 'Escape' && !saving) setEditing(false);
            }}
            disabled={saving}
            inputProps={{ 'aria-label': intl.formatMessage(messages.inputLabel), max: today }}
          />
          <div className={styles.actions}>
            <Button
              disabled={saving}
              label={
                <FormattedMessage
                  id="global.cancel"
                  defaultMessage="Cancel"
                  description="Reusable label for cancel buttons"
                />
              }
              onClick={() => setEditing(false)}
              size="small"
              themeMode
              variant="text"
            />
            <Button
              disabled={!canSave}
              label={
                <FormattedMessage
                  id="documentPublishedAtField.save"
                  defaultMessage="Save date"
                  description="Button that saves the publication date of a document"
                />
              }
              onClick={save}
              size="small"
            />
          </div>
        </div>
      ) : savedAt ? (
        // In UTC, so the day is the one the picker opens on; a time from the source is shown with its zone to explain it
        <FormattedDate
          value={savedAt}
          timeZone="UTC"
          day="numeric"
          month="short"
          year="numeric"
          {...(hasTime && { hour: 'numeric', minute: 'numeric', timeZoneName: 'short' })}
        />
      ) : (
        <EmptyState
          layout="paragraph"
          message={
            <FormattedMessage
              id="documentPublishedAtField.empty"
              defaultMessage="Not set. Add one so the chatbot can tell how recent this document is."
              description="Shown in place of the publication date of a document when it has none, inviting to add one with the Edit button"
            />
          }
        />
      )}
    </PreviewDetails.Field>
  );
};

export default DocumentPublishedAtField;
