import { Toast as ToastPrimitive } from 'radix-ui';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { ToastProvider } from '@hooks/useToast';

import DocumentPublishedAtField from './DocumentPublishedAtField';

const renderField = (value: string | null, onSave = vi.fn().mockResolvedValue(undefined)) => {
  render(
    <IntlProvider locale="en">
      <ToastPrimitive.Provider>
        <ToastProvider>
          <DocumentPublishedAtField value={value} onSave={onSave} />
        </ToastProvider>
        <ToastPrimitive.Viewport />
      </ToastPrimitive.Provider>
    </IntlProvider>,
  );
  return onSave;
};

const dateInput = () => screen.getByLabelText('Publication date');
const saveButton = () => screen.getByRole('button', { name: 'Save date' });

describe('DocumentPublishedAtField', () => {
  it('sets a date on a document that has none', async () => {
    const onSave = renderField(null);
    expect(screen.getByText(/Not set/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(saveButton()).toBeDisabled();
    fireEvent.change(dateInput(), { target: { value: '2026-01-15' } });
    fireEvent.click(saveButton());

    expect(onSave).toHaveBeenCalledWith('2026-01-15');
    expect(await screen.findByText('Jan 15, 2026')).toBeInTheDocument();
  });

  it('does not save a date in the future', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 15, 12));
    renderField(null);

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(dateInput()).toHaveAttribute('max', '2026-01-15');
    fireEvent.change(dateInput(), { target: { value: '2026-01-16' } });
    expect(saveButton()).toBeDisabled();
    fireEvent.change(dateInput(), { target: { value: '2026-01-15' } });
    expect(saveButton()).toBeEnabled();

    vi.useRealTimers();
  });

  it('shows the saved date as the UTC day it was set to', () => {
    renderField('2026-01-15T00:00:00.000Z');
    expect(screen.getByText('Jan 15, 2026')).toBeInTheDocument();
  });

  it('shows a time from the source in UTC, with the zone, on the day the picker opens on', () => {
    renderField('2026-01-16T04:30:00.000Z');
    expect(screen.getByText('Jan 16, 2026, 4:30 AM UTC')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(dateInput()).toHaveValue('2026-01-16');
  });

  it('keeps editing when the date cannot be saved', async () => {
    renderField('2026-01-15T00:00:00.000Z', vi.fn().mockRejectedValue(new Error('failed')));

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(dateInput(), { target: { value: '2025-12-01' } });
    fireEvent.click(saveButton());

    expect(await screen.findByText('We couldn’t save the publication date. Please try again.')).toBeInTheDocument();
    expect(dateInput()).toHaveValue('2025-12-01');
  });
});
