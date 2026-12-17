import { Tooltip } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Notebook } from '@customTypes/notebook';

import { fetchNotebookSummary } from '@services/NotebooksService';

import NotebookSummaryPanel from './NotebookSummaryPanel';

vi.mock('@root/SessionContext', () => ({
  useSession: () => ({ currentHubId: () => 1 }),
}));

vi.mock('@services/NotebooksService', () => ({
  fetchNotebookSummary: vi.fn(),
  publishNotebook: vi.fn(),
  unpublishNotebook: vi.fn(),
  updateNotebook: vi.fn(),
}));

vi.mock('@hooks/useToast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

vi.mock('@components/MarkdownEditor', () => ({
  default: ({ initialValue }: { initialValue: string }) => <div>{initialValue}</div>,
}));

const reviewWarning = 'Someone unpublished a notebook included in this one. This summary may still mention it, so review it.';
const publishedWarning = 'Someone unpublished a notebook included in this one. This published summary may still mention it, and the chatbot uses it. Unpublish the summary to update it.';

const notebook = {
  id: 1,
  name: 'Notebook',
  summary: 'Summary text',
  published: false,
  summary_stale: true,
  user: { name: 'Ana', email: 'ana@example.org' },
};

const renderPanel = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <IntlProvider locale="en" messages={{}}>
      <Tooltip.Provider>
        <NotebookSummaryPanel notebookId={notebook.id} />
      </Tooltip.Provider>
    </IntlProvider>
  </QueryClientProvider>
);

describe('NotebookSummaryPanel', () => {
  beforeEach(() => {
    vi.mocked(fetchNotebookSummary).mockResolvedValue(notebook as unknown as Notebook);
  });

  it('asks to review the summary when a notebook included in it was unpublished', async () => {
    renderPanel();

    expect(await screen.findByText(reviewWarning)).toBeInTheDocument();
  });

  it('asks to unpublish the summary when it is published', async () => {
    vi.mocked(fetchNotebookSummary).mockResolvedValue({ ...notebook, published: true } as unknown as Notebook);

    renderPanel();

    expect(await screen.findByText(publishedWarning)).toBeInTheDocument();
  });

  it('hides the warning once dismissed', async () => {
    renderPanel();
    await screen.findByText(reviewWarning);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText(reviewWarning)).not.toBeInTheDocument();
  });

  it('shows no warning when the summary is not stale', async () => {
    vi.mocked(fetchNotebookSummary).mockResolvedValue({ ...notebook, summary_stale: false } as unknown as Notebook);

    renderPanel();

    expect(await screen.findByText('Summary text')).toBeInTheDocument();
    expect(screen.queryByText(reviewWarning)).not.toBeInTheDocument();
  });
});
