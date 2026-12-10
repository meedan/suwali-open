import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { updateBotAttributes } from '@services/HubService';

import AvailableLanguagesForm from './AvailableLanguagesForm';

vi.mock('@tanstack/react-query', async () => ({
  ...(await vi.importActual('@tanstack/react-query')),
  useQuery: vi.fn(),
}));

vi.mock('@services/HubService', () => ({
  updateBotAttributes: vi.fn(),
}));

vi.mock('@ui-components/layout/Modal', () => ({
  Modal: ({ title, body, actions, open }: { title: React.ReactNode; body: React.ReactNode; actions: React.ReactNode; open: boolean }) =>
    open ? (
      <dialog open>
        <div>{title}</div>
        <div>{body}</div>
        <div>{actions}</div>
      </dialog>
    ) : null,
}));

vi.mock('@ui-components/input/SelectInput', () => ({
  Select: ({ children, value, onValueChange, 'aria-label': ariaLabel }: { children: React.ReactNode; value?: string; onValueChange?: (value: string) => void; 'aria-label'?: string }) => (
    <select aria-label={ariaLabel} value={value} onChange={e => onValueChange?.(e.target.value)}>
      {children}
    </select>
  ),
  SelectItem: ({ children, value }: { children: React.ReactNode; value: string }) => (
    <option value={value}>{children}</option>
  ),
}));

const mockLanguages = [
  { code: 'en', name: 'English' },
  { code: 'pt', name: 'Português' },
  { code: 'es', name: 'Español' },
];

const renderForm = (props: Partial<React.ComponentProps<typeof AvailableLanguagesForm>> = {}) => {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <IntlProvider locale="en" messages={{}}>
        <AvailableLanguagesForm hubId={1} {...props} />
      </IntlProvider>
    </QueryClientProvider>
  );
};

describe('AvailableLanguagesForm', () => {
  beforeEach(() => {
    vi.mocked(updateBotAttributes).mockReset();
    vi.mocked(useQuery).mockReturnValue({
      data: { languages: mockLanguages },
      isPending: false,
      error: null,
      status: 'success',
    } as UseQueryResult<unknown, unknown>);
  });

  const defaultSelect = () => screen.getByRole('combobox', { name: 'Default language' });
  const defaultOptions = () => within(defaultSelect()).getAllByRole('option').map(option => option.textContent);
  const chooseOnly = () => fireEvent.click(screen.getByRole('radio', { name: /Only languages you choose/ }));

  describe('most languages', () => {
    it('is chosen until languages are saved, with English as the default', () => {
      renderForm();

      expect(screen.getByRole('radio', { name: /Most languages/ })).toBeChecked();
      expect(defaultSelect()).toHaveValue('en');
    });

    it('names the languages answers are most reliable in, without offering them as a list to pick from', () => {
      renderForm();

      expect(screen.getByText(/each end-user writes in/)).toHaveTextContent('Your chatbot tries to respond in the language each end-user writes in. Its answers are most reliable in English, Portuguese, and Spanish.');
      expect(screen.getByText(/In less common languages and dialects/)).toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('offers every language as the default', () => {
      renderForm();

      expect(defaultOptions()).toEqual(['English', 'Português (Portuguese)', 'Español (Spanish)']);
    });

    it('saves no supported languages, along with the default', async () => {
      renderForm();

      fireEvent.change(defaultSelect(), { target: { value: 'es' } });
      fireEvent.click(screen.getByRole('button', { name: 'Add languages' }));

      await vi.waitFor(() => expect(updateBotAttributes).toHaveBeenCalledWith(1, { default_language: 'es', supported_languages: [] }));
    });
  });

  describe('only languages you choose', () => {
    it('gives each language its own name, and followed by the reader’s name for it when that differs', () => {
      renderForm();
      chooseOnly();

      expect(screen.getByRole('checkbox', { name: 'English' })).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Español (Spanish)' })).toBeInTheDocument();
      expect(screen.getByText('Español')).toHaveAttribute('lang', 'es');
    });

    it('starts from the default language', () => {
      renderForm();
      chooseOnly();

      expect(screen.getByRole('checkbox', { name: 'English' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Português (Portuguese)' })).not.toBeChecked();
    });

    it('keeps the last language from being cleared, and makes it the default without asking', () => {
      renderForm();
      chooseOnly();

      expect(screen.getByRole('checkbox', { name: 'English' })).toBeDisabled();
      expect(screen.queryByRole('combobox', { name: 'Default language' })).not.toBeInTheDocument();
    });

    it('offers only the chosen languages as the default', () => {
      renderForm();
      chooseOnly();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Español (Spanish)' }));

      expect(defaultOptions()).toEqual(['English', 'Español (Spanish)']);
      expect(screen.getByRole('checkbox', { name: 'English' })).toBeEnabled();
    });

    it('moves the default to another chosen language when the default is cleared', () => {
      renderForm();
      chooseOnly();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Español (Spanish)' }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'Português (Portuguese)' }));
      fireEvent.click(screen.getByRole('checkbox', { name: 'English' }));

      expect(defaultSelect()).toHaveValue('es');
    });

    it('saves the chosen languages', async () => {
      renderForm();
      chooseOnly();
      fireEvent.click(screen.getByRole('checkbox', { name: 'Español (Spanish)' }));
      fireEvent.click(screen.getByRole('button', { name: 'Add languages' }));

      await vi.waitFor(() => expect(updateBotAttributes).toHaveBeenCalledWith(1, { default_language: 'en', supported_languages: ['en', 'es'] }));
    });

    it('is chosen when languages are saved', () => {
      renderForm({ hasSavedValue: true, currentBotAttributes: { supported_languages: ['en', 'pt'], default_language: 'pt' } });

      expect(screen.getByRole('radio', { name: /Only languages you choose/ })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Português (Portuguese)' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Español (Spanish)' })).not.toBeChecked();
      expect(defaultSelect()).toHaveValue('pt');
    });
  });

  it('renders the submit button', () => {
    renderForm();
    expect(screen.getByRole('button', { name: 'Add languages' })).toBeInTheDocument();
  });

  it('renders the save button in edit mode', () => {
    renderForm({
      hasSavedValue: true,
      currentBotAttributes: { supported_languages: ['en', 'pt'], default_language: 'en' },
    });
    expect(screen.getByRole('button', { name: 'Save languages' })).toBeInTheDocument();
  });

  it('renders the remove button in edit mode', () => {
    renderForm({
      hasSavedValue: true,
      currentBotAttributes: { supported_languages: ['en', 'pt'], default_language: 'en' },
    });
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument();
  });

  it('offers nothing to remove while no languages are saved', () => {
    renderForm({ hasSavedValue: true, currentBotAttributes: {} });

    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
  });

  it('shows delete confirmation modal when remove is clicked', () => {
    renderForm({
      hasSavedValue: true,
      currentBotAttributes: { supported_languages: ['en', 'pt'], default_language: 'en' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.getByText('Remove personalization?')).toBeInTheDocument();
  });

  describe('editing saved languages', () => {
    const saved = { supported_languages: ['en', 'es'], default_language: 'en' };

    it('keeps save off and hides discard until something changes', () => {
      renderForm({ hasSavedValue: true, currentBotAttributes: saved });

      expect(screen.getByRole('button', { name: 'Save languages' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Discard changes' })).not.toBeInTheDocument();
    });

    it('goes back to what was saved on discard', () => {
      renderForm({ hasSavedValue: true, currentBotAttributes: saved });

      fireEvent.click(screen.getByRole('checkbox', { name: 'Español (Spanish)' }));
      expect(screen.getByRole('button', { name: 'Save languages' })).toBeEnabled();

      fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
      expect(screen.getByRole('checkbox', { name: 'Español (Spanish)' })).toBeChecked();
      expect(screen.getByRole('button', { name: 'Save languages' })).toBeDisabled();
    });

    it('counts switching to most languages as a change', () => {
      renderForm({ hasSavedValue: true, currentBotAttributes: saved });

      fireEvent.click(screen.getByRole('radio', { name: /Most languages/ }));
      expect(screen.getByRole('button', { name: 'Save languages' })).toBeEnabled();
    });
  });
});
