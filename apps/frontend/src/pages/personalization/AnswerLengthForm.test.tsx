import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { Hub, TuningSuggestions } from '@customTypes/hub';

import { updateHubTuning } from '@services/HubService';

import { buildHub } from '@root/test/fixtures/hub';
import { buildTuningSuggestions } from '@root/test/fixtures/tuningSuggestions';

import AnswerLengthForm from './AnswerLengthForm';

vi.mock('@services/HubService', () => ({
  updateHubTuning: vi.fn(),
}));

// The preview has its own tests; here only the unsaved tuning each form hands it matters
vi.mock('./TuningPreview', () => ({
  default: ({ tuning }: { tuning: object }) => <output aria-label="Preview tuning">{JSON.stringify(tuning)}</output>,
}));

const smsNotConnected = buildTuningSuggestions();
const smsConnected = buildTuningSuggestions({ answer_length: { value: 'short', reasons: [{ code: 'sms_connected' }] } });

const renderForm = (hub: Partial<Hub>, suggestions?: TuningSuggestions) => {
  const onSuccess = vi.fn();
  render(
    <IntlProvider locale="en" messages={{}}>
      <TooltipPrimitive.Provider>
        <AnswerLengthForm hub={buildHub(hub)} suggestions={suggestions} onError={vi.fn()} onSuccess={onSuccess} />
      </TooltipPrimitive.Provider>
    </IntlProvider>
  );
  return { onSuccess };
};

const saveButton = () => screen.getByRole('button', { name: 'Save answer length' });

describe('AnswerLengthForm', () => {
  beforeEach(() => {
    vi.mocked(updateHubTuning).mockReset().mockResolvedValue(buildHub());
  });

  it('offers short and standard answers, standard by default', () => {
    renderForm({ tuning: {} }, smsNotConnected);

    expect(screen.getByRole('radio', { name: /Short/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Standard.*Default/ })).toBeChecked();
  });

  it('recommends nothing without SMS, with nothing to save', () => {
    renderForm({ tuning: {} }, smsNotConnected);

    expect(screen.queryByText('Recommended for your chatbot')).not.toBeInTheDocument();
    expect(screen.queryByText('Your settings match your data')).not.toBeInTheDocument();
    expect(screen.queryByText('Recommended')).not.toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it('starts on an open recommendation, with the reason for it, and saves it', async () => {
    const { onSuccess } = renderForm({ tuning: {} }, smsConnected);

    expect(screen.getByRole('radio', { name: /Short/ })).toBeChecked();
    expect(screen.getByText('Recommended for your chatbot')).toBeInTheDocument();
    expect(screen.getByText(/SMS is connected/)).toBeInTheDocument();

    fireEvent.click(saveButton());

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(updateHubTuning).toHaveBeenCalledWith(1, { answer_length: 'short' });
  });

  it('keeps the current setting as the admin’s choice', async () => {
    const { onSuccess } = renderForm({ tuning: {} }, smsConnected);

    fireEvent.click(screen.getByRole('button', { name: 'Keep current setting' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(updateHubTuning).toHaveBeenCalledWith(1, { answer_length: 'long' });
  });

  it('saves the current length when the admin chooses it over an open recommendation', async () => {
    const { onSuccess } = renderForm({ tuning: {} }, smsConnected);

    fireEvent.click(screen.getByRole('radio', { name: /Standard/ }));
    fireEvent.click(saveButton());

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(updateHubTuning).toHaveBeenCalledWith(1, { answer_length: 'long' });
  });

  it('starts on a setting the admin chose, and selects the recommendation without saving it', () => {
    renderForm({ tuning: { answer_length: 'long' } }, smsConnected);

    expect(screen.getByRole('radio', { name: /Standard/ })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Use recommended option' }));

    expect(screen.getByRole('radio', { name: /Short/ })).toBeChecked();
    expect(saveButton()).toBeEnabled();
    expect(updateHubTuning).not.toHaveBeenCalled();
  });

  it('previews answers with the selected length before it is saved', () => {
    renderForm({ tuning: {} }, smsNotConnected);

    expect(screen.getByRole('status', { name: 'Preview tuning' })).toHaveTextContent('{"answer_length":"long"}');

    fireEvent.click(screen.getByRole('radio', { name: /Short/ }));

    expect(screen.getByRole('status', { name: 'Preview tuning' })).toHaveTextContent('{"answer_length":"short"}');
    expect(updateHubTuning).not.toHaveBeenCalled();
  });

  it('shows no recommendation until the suggestions load', () => {
    renderForm({ tuning: {} });

    expect(screen.queryByText('Recommended for your chatbot')).not.toBeInTheDocument();
    expect(screen.queryByText('Your settings match your data')).not.toBeInTheDocument();
  });
});
