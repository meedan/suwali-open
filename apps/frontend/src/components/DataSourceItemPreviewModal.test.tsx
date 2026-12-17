import { Toast as ToastPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Document } from '@customTypes/document';

import { fetchDocument, updateDocumentPublicUrl } from '@services/DocumentsService';

import { ToastProvider } from '@hooks/useToast';

import DataSourceItemPreviewModal from './DataSourceItemPreviewModal';

vi.mock('./PreviewModalBase', () => ({
  default: ({ topDetails }: { topDetails: React.ReactNode }) => <div>{topDetails}</div>,
}));

vi.mock('@services/DocumentsService', () => ({
  fetchDocument: vi.fn(),
  updateDocumentPublicUrl: vi.fn(),
  updateDocumentPublishedAt: vi.fn(),
  updateDocumentSummary: vi.fn(),
}));

vi.mock('@services/SourcesService', () => ({ fetchSource: vi.fn(() => new Promise(() => {})) }));

vi.mock('@services/AboutService', () => ({ fetchAbout: vi.fn().mockResolvedValue({ max_public_url_length: 1000 }) }));

vi.mock('@root/SessionContext', () => ({ useSession: () => ({ currentHubId: () => 1 }) }));

const document: Document = {
  id: 1,
  content: 'Some text.',
  document_size: '1 KB',
  document_type: 'txt',
  external_url: '',
  public_url: 'https://example.com/a',
  file_url: null,
  title: 'notes.txt',
  summary: null,
  ai_summary: null,
  updated_at: '2024-01-01T00:00:00Z',
  published_at: null,
  source_id: 2,
  refresh_supported: false,
  priority_tier: 1,
};

const renderModal = () => render(
  <IntlProvider locale="en" messages={{}}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastPrimitive.Provider>
        <ToastProvider>
          <TooltipPrimitive.Provider>
            <DataSourceItemPreviewModal id={1} type="Document" open={true} onOpenChange={vi.fn()} />
          </TooltipPrimitive.Provider>
        </ToastProvider>
      </ToastPrimitive.Provider>
    </QueryClientProvider>
  </IntlProvider>
);

describe('DataSourceItemPreviewModal', () => {
  it('shows the saved public URL as soon as it is saved', async () => {
    vi.mocked(fetchDocument).mockResolvedValueOnce(document).mockReturnValue(new Promise(() => {}));
    vi.mocked(updateDocumentPublicUrl).mockResolvedValue({ ...document, public_url: 'https://example.com/b' });
    renderModal();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit URL' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), { target: { value: 'https://example.com/b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set URL' }));

    expect(await screen.findByRole('link', { name: 'https://example.com/b' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'https://example.com/a' })).not.toBeInTheDocument();
    expect(updateDocumentPublicUrl).toHaveBeenCalledWith(1, 'https://example.com/b');
  });
});
