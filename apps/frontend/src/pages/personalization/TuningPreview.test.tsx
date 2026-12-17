import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { HubTuning } from '@customTypes/hub';

import { fetchTuningPreview } from '@services/HubService';

import { HttpError } from '@root/NetworkLayer';

import TuningPreview from './TuningPreview';

vi.mock('@services/HubService', () => ({
  fetchTuningPreview: vi.fn(),
}));

const renderPreview = (tuning: HubTuning) => {
  const queryClient = new QueryClient();
  const view = (props: HubTuning) => (
    <QueryClientProvider client={queryClient}>
      <IntlProvider locale="en" messages={{}}>
        <TuningPreview hubId={7} tuning={props} />
      </IntlProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(view(tuning));
  return { rerender: (next: HubTuning) => rerender(view(next)) };
};

const ask = (question: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Question' }), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview answer' }));
};

describe('TuningPreview', () => {
  beforeEach(() => {
    vi.mocked(fetchTuningPreview).mockReset();
  });

  it('can’t be sent without a question', () => {
    renderPreview({});

    fireEvent.change(screen.getByRole('textbox', { name: 'Question' }), { target: { value: '   ' } });

    expect(screen.getByRole('button', { name: 'Preview answer' })).toBeDisabled();
  });

  it('answers the question with the tuning being edited, accepting no other until then', async () => {
    let resolve: (answer: string) => void = () => {};
    vi.mocked(fetchTuningPreview).mockReturnValue(new Promise(r => { resolve = r; }));
    renderPreview({ answer_length: 'short' });

    ask('  What happened today?  ');

    await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument());
    expect(fetchTuningPreview).toHaveBeenCalledWith({ hubId: 7, question: 'What happened today?', tuning: { answer_length: 'short' } });

    resolve('A short answer.');

    expect(await screen.findByText('A short answer.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate another example' })).toBeEnabled();
  });

  it('sends the question with Enter', async () => {
    vi.mocked(fetchTuningPreview).mockResolvedValue('An answer.');
    renderPreview({});

    const field = screen.getByRole('textbox', { name: 'Question' });
    fireEvent.change(field, { target: { value: 'Where do I vote?' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    expect(await screen.findByText('An answer.')).toBeInTheDocument();
  });

  it('drops the answer when the question changes', async () => {
    vi.mocked(fetchTuningPreview).mockResolvedValue('An answer.');
    renderPreview({});

    ask('What happened today?');
    await screen.findByText('An answer.');

    fireEvent.change(screen.getByRole('textbox', { name: 'Question' }), { target: { value: 'Where do I vote?' } });

    expect(screen.queryByText('An answer.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview answer' })).toBeEnabled();
  });

  it('notes when the settings change after an answer', async () => {
    vi.mocked(fetchTuningPreview).mockResolvedValue('An answer.');
    const { rerender } = renderPreview({ answer_length: 'short' });

    ask('What happened today?');
    await screen.findByText('An answer.');
    expect(screen.queryByText(/You changed the settings after this answer/)).not.toBeInTheDocument();

    rerender({ answer_length: 'long' });

    expect(screen.getByText(/You changed the settings after this answer/)).toBeInTheDocument();
  });

  it('says when the answer can’t be generated', async () => {
    vi.mocked(fetchTuningPreview).mockRejectedValue(new HttpError(400, { error: 'Service unavailable' }, new Headers()));
    renderPreview({});

    ask('What happened today?');

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t generate an answer. Try again.');
  });

  it('says when too many answers were previewed', async () => {
    vi.mocked(fetchTuningPreview).mockRejectedValue(new HttpError(429, {}, new Headers()));
    renderPreview({});

    ask('What happened today?');

    expect(await screen.findByRole('alert')).toHaveTextContent(/previewed many answers in a short time/);
  });
});
