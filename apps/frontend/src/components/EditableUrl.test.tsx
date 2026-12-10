import { Toast as ToastPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { ToastProvider } from '@hooks/useToast';

import EditableUrl from './EditableUrl';

const MAX_LENGTH = 40;

const renderEditableUrl = (value: string | null, onSave = vi.fn().mockResolvedValue(undefined)) => {
  render(
    <IntlProvider locale="en">
      <ToastPrimitive.Provider>
        <ToastProvider>
          <TooltipPrimitive.Provider>
            <EditableUrl
              value={value}
              onSave={onSave}
              addLabel="Add a URL"
              addHelp="Help for adding"
              editHelp="Help for editing"
              maxLength={MAX_LENGTH}
            />
          </TooltipPrimitive.Provider>
        </ToastProvider>
        <ToastPrimitive.Viewport />
      </ToastPrimitive.Provider>
    </IntlProvider>,
  );
  return onSave;
};

const urlInput = () => screen.getByRole('textbox', { name: 'URL' });
const saveButton = () => screen.getByRole('button', { name: 'Set URL' });

const openField = () => fireEvent.click(
  screen.queryByRole('button', { name: 'Edit URL' }) ?? screen.getByRole('button', { name: 'Add a URL' })
);

const edit = (text: string) => {
  openField();
  fireEvent.change(urlInput(), { target: { value: text } });
};

describe('EditableUrl', () => {
  describe('with a public URL', () => {
    it('links to the URL in a new tab', () => {
      renderEditableUrl('https://example.com/a');

      const link = screen.getByRole('link', { name: 'https://example.com/a' });
      expect(link).toHaveAttribute('href', 'https://example.com/a');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('dir', 'ltr');
    });

    it('opens the URL for editing from the pencil, not the link', () => {
      renderEditableUrl('https://example.com/a');

      fireEvent.click(screen.getByRole('link', { name: 'https://example.com/a' }));
      expect(screen.queryByRole('textbox', { name: 'URL' })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Edit URL' }));
      expect(urlInput()).toHaveValue('https://example.com/a');
    });
  });

  describe('without a public URL', () => {
    it('opens an empty field from the invitation to add one', () => {
      renderEditableUrl(null);

      fireEvent.click(screen.getByRole('button', { name: 'Add a URL' }));

      expect(urlInput()).toHaveValue('');
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('offers only the invitation, not the pencil', () => {
      renderEditableUrl(null);

      expect(screen.queryByRole('button', { name: 'Edit URL' })).not.toBeInTheDocument();
    });
  });

  describe('editing', () => {
    it('explains adding a URL', async () => {
      renderEditableUrl(null);

      fireEvent.focus(screen.getByRole('button', { name: 'Add a URL' }));

      expect(await screen.findByRole('tooltip')).toHaveTextContent('Help for adding');
    });

    it('explains editing a URL', async () => {
      renderEditableUrl('https://example.com/a');

      fireEvent.focus(screen.getByRole('button', { name: 'Edit URL' }));

      expect(await screen.findByRole('tooltip')).toHaveTextContent('Help for editing');
    });

    it('saves the tidied URL and closes the field', async () => {
      const onSave = renderEditableUrl(null);

      edit('example.com/b');
      fireEvent.click(saveButton());

      expect(onSave).toHaveBeenCalledWith('https://example.com/b');
      expect(await screen.findByText('URL saved')).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'URL' })).not.toBeInTheDocument();
    });

    it('saves when Enter is pressed', () => {
      const onSave = renderEditableUrl(null);

      edit('https://example.com/b');
      fireEvent.keyDown(urlInput(), { key: 'Enter' });

      expect(onSave).toHaveBeenCalledWith('https://example.com/b');
    });

    it('clears the URL when saved empty', () => {
      const onSave = renderEditableUrl('https://example.com/a');

      edit('');
      fireEvent.click(saveButton());

      expect(onSave).toHaveBeenCalledWith('');
    });

    it('does not save an unchanged URL', () => {
      const onSave = renderEditableUrl('https://example.com/a');

      edit('https://example.com/a');

      expect(saveButton()).toBeDisabled();
      fireEvent.keyDown(urlInput(), { key: 'Enter' });
      expect(onSave).not.toHaveBeenCalled();
    });

    it('does not save an invalid URL', () => {
      const onSave = renderEditableUrl(null);

      edit('not a url');

      expect(saveButton()).toBeDisabled();
      fireEvent.keyDown(urlInput(), { key: 'Enter' });
      expect(onSave).not.toHaveBeenCalled();
    });

    it('does not save a URL longer than the limit', () => {
      const onSave = renderEditableUrl(null);

      edit(`https://example.com/${'a'.repeat(MAX_LENGTH)}`);

      expect(saveButton()).toBeDisabled();
      fireEvent.keyDown(urlInput(), { key: 'Enter' });
      expect(onSave).not.toHaveBeenCalled();
    });

    it('says how far over the limit a URL is', async () => {
      renderEditableUrl(null);

      edit(`https://example.com/${'a'.repeat(MAX_LENGTH)}`);

      expect(await screen.findByText('60 / 40 characters')).toBeInTheDocument();
    });

    it('does not count a URL within the limit', () => {
      renderEditableUrl(null);

      edit('https://example.com/b');

      expect(screen.queryByText(/characters/)).not.toBeInTheDocument();
    });

    it('cannot be saved twice while saving', () => {
      const onSave = renderEditableUrl(null, vi.fn(() => new Promise<void>(() => {})));

      edit('https://example.com/b');
      fireEvent.click(saveButton());

      expect(saveButton()).toBeDisabled();
      fireEvent.keyDown(urlInput(), { key: 'Enter' });
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    it('keeps the typed URL and says so when saving fails', async () => {
      renderEditableUrl(null, vi.fn().mockRejectedValue(new Error('rejected')));

      edit('https://example.com/b');
      fireEvent.click(saveButton());

      expect(await screen.findByText('We couldn’t save the URL. Please try again.')).toBeInTheDocument();
      expect(urlInput()).toHaveValue('https://example.com/b');
    });
  });

  describe('cancelling', () => {
    it('restores the URL when Cancel is clicked', () => {
      const onSave = renderEditableUrl('https://example.com/a');

      edit('https://example.com/b');
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.getByRole('link', { name: 'https://example.com/a' })).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });

    it('restores the URL when Escape is pressed', () => {
      renderEditableUrl('https://example.com/a');

      edit('https://example.com/b');
      fireEvent.keyDown(urlInput(), { key: 'Escape' });

      expect(screen.getByRole('link', { name: 'https://example.com/a' })).toBeInTheDocument();
    });

    it('restores the URL when clicking outside', () => {
      renderEditableUrl('https://example.com/a');

      edit('https://example.com/b');
      fireEvent.mouseDown(document.body);

      expect(screen.getByRole('link', { name: 'https://example.com/a' })).toBeInTheDocument();
    });

    it('stays open when clicking outside while saving', () => {
      renderEditableUrl(null, vi.fn(() => new Promise<void>(() => {})));

      edit('https://example.com/b');
      fireEvent.click(saveButton());
      fireEvent.mouseDown(document.body);

      expect(urlInput()).toHaveValue('https://example.com/b');
    });
  });
});
