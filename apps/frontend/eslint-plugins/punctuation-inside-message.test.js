import { RuleTester } from 'eslint';
import { afterAll, describe, it } from 'vitest';

import rule from './punctuation-inside-message.js';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

const message = '<FormattedMessage id="a" defaultMessage="Role" description="d" />';

ruleTester.run('punctuation-inside-message', rule, {
  valid: [
    // The punctuation is in the message, with the value as a placeholder.
    '<small><FormattedMessage id="a" defaultMessage="<strong>Role:</strong> {role}" description="d" /></small>',
    // A space between a message and a value is layout, not punctuation.
    `<p>${message} {role}</p>`,
    `<p>${message}{' '}{role}</p>`,
    // Line breaks around a message are dropped by JSX.
    `<p>
  ${message}
</p>`,
    // A ternary's colon is code, not text.
    `cond ? ${message} : <FormattedMessage id="b" defaultMessage="Editor" description="d" />`,
    // Punctuation with no message beside it.
    '<p>{count}: {name}</p>',
    '<p>({count})</p>',
    // Text with letters is no-hardcoded-ui-text’s to report.
    `<p>${message} and more</p>`,
    // A wrapper that holds more than a message is not a translated whole.
    `<p><strong>${message}<Icon /></strong>: {role}</p>`,
    // Template literals that don’t join a message.
    'const path = `${base}/${id}`',
    'const label = `${count}: ${name}`',
    'const key = `${intl.formatMessage(a)}`',
  ],
  invalid: [
    {
      // The shape a review caught: the label’s colon outside the message.
      code: `<small><strong>${message}:</strong> {role}</small>`,
      errors: [{ messageId: 'outside', data: { text: ':' } }],
    },
    {
      code: `<p>${message}: {email}</p>`,
      errors: [{ messageId: 'outside', data: { text: ':' } }],
    },
    {
      // Beside an element that holds only a message.
      code: `<p><strong>${message}</strong>: {name}</p>`,
      errors: [{ messageId: 'outside', data: { text: ':' } }],
    },
    {
      code: '<p>{intl.formatMessage(messages.a)}, {b}</p>',
      errors: [{ messageId: 'outside', data: { text: ',' } }],
    },
    {
      code: `<p>({count}) ${message}</p>`,
      errors: [{ messageId: 'outside', data: { text: ')' } }],
    },
    {
      code: `<p>${message}.</p>`,
      errors: [{ messageId: 'outside', data: { text: '.' } }],
    },
    {
      // A destructured formatMessage counts too.
      code: '<p>{formatMessage(messages.a)} – {b}</p>',
      errors: [{ messageId: 'outside', data: { text: '–' } }],
    },
    {
      code: 'const text = `${intl.formatMessage(a)}, ${intl.formatMessage(b)}`',
      errors: [{ messageId: 'joined', data: { text: ',' } }],
    },
    {
      code: 'const text = `${intl.formatMessage(a)}: ${value}`',
      errors: [{ messageId: 'joined', data: { text: ':' } }],
    },
    {
      code: 'const text = `(${count}) ${formatMessage(a)}`',
      errors: [{ messageId: 'joined', data: { text: ')' } }],
    },
  ],
});
