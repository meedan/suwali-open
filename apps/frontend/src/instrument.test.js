import { describe, expect, it, vi } from 'vitest';

vi.mock('@sentry/react', () => ({
  init: vi.fn(),
  browserTracingIntegration: vi.fn(),
  replayIntegration: vi.fn(),
}));

const { scrubSecrets } = await import('./instrument');

describe('scrubSecrets', () => {
  it('filters secret URL params in nested strings', () => {
    const event = { request: { url: 'https://x.test/invite?token=abc&lang=en' }, tags: ['?confirmation_token=xyz'] };

    expect(scrubSecrets(event)).toEqual({
      request: { url: 'https://x.test/invite?token=[Filtered]&lang=en' },
      tags: ['?confirmation_token=[Filtered]'],
    });
  });

  it('handles circular references', () => {
    const event = { url: '/reset?token=abc' };
    event.self = event;

    const scrubbed = scrubSecrets(event);

    expect(scrubbed.url).toBe('/reset?token=[Filtered]');
    expect(scrubbed.self).toBe(scrubbed);
  });

  it('leaves class instances untouched', () => {
    const element = document.createElement('div');
    const error = new Error('boom');

    const scrubbed = scrubSecrets({ element, error });

    expect(scrubbed.element).toBe(element);
    expect(scrubbed.error).toBe(error);
  });
});
