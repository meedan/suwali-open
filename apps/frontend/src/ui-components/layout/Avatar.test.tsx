import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import Avatar from './Avatar';

const shownFallback = (avatar: React.ReactElement) => render(avatar).container.textContent;

describe('Avatar', () => {
  it('shows the first and last initials of a person with several names', () => {
    expect(shownFallback(<Avatar name="Ana María López" />)).toBe('AL');
  });

  it('shows one initial for a person with one name', () => {
    expect(shownFallback(<Avatar name="ana" />)).toBe('A');
  });

  it('shows the first letter of the email address for a person with no name', () => {
    expect(shownFallback(<Avatar name="  " email="ana@example.org" />)).toBe('A');
  });

  it('shows one initial for a hub, even when its name has several words', () => {
    expect(shownFallback(<Avatar kind="hub" name="the daily news" />)).toBe('T');
  });

  it('keeps an emoji whole when a hub name starts with one', () => {
    expect(shownFallback(<Avatar kind="hub" name="🌍 World desk" />)).toBe('🌍');
  });

  it('shows an icon instead of initials when there is no name or email', () => {
    const { container } = render(<Avatar kind="hub" />);

    expect(container.textContent).toBe('');
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('names the avatar after the person or hub', () => {
    render(<Avatar kind="hub" name="World desk" />);

    expect(screen.getByTitle('World desk')).toBeInTheDocument();
  });

  it('leaves out the name tooltip when asked, as when the name is already shown', () => {
    render(<Avatar kind="hub" name="World desk" hideTitle />);

    expect(screen.queryByTitle('World desk')).not.toBeInTheDocument();
  });
});
