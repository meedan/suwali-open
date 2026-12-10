import { RuleTester } from 'eslint';
import { afterAll, describe, it } from 'vitest';

import rule from './plural-full-sentence.js';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

const message = defaultMessage => `<FormattedMessage id="a" defaultMessage="${defaultMessage}" description="d" />`;
const fragment = (type, name) => ({ messageId: 'fragment', data: { type, name } });

ruleTester.run('plural-full-sentence', rule, {
  valid: [
    message('{days, plural, one {# day left on your free trial!} other {# days left on your free trial!}}'),
    // Two counts: one plural nested in each branch of the other, with the outer count as {answerCount, number}.
    message('{answerCount, plural, one {{days, plural, one {Based on {answerCount, number} answer over the last # day} other {Based on {answerCount, number} answer over the last # days}}} other {{days, plural, one {Based on {answerCount, number} answers over the last # day} other {Based on {answerCount, number} answers over the last # days}}}}'),
    message('{role, select, admin {You’re an admin} other {You’re a member}}'),
    // Short labels: only other values and punctuation beside the plural.
    message('{name}, {count, plural, one {# item} other {# items}}'),
    message('{hub} ({count, plural, one {# error} other {# errors}})'),
    message('Plain text with {count} and no plural'),
    // Only defaultMessage is a message.
    '<FormattedMessage id="a" defaultMessage="Saved" description="{count, plural, one {#} other {#}} items" />',
    // Malformed messages are npm run extract’s to report.
    message('{count, plural, one {# item}'),
  ],
  invalid: [
    {
      // #1575
      code: message('{days} {days, plural, one {day} other {days}} left on your free trial!'),
      errors: [fragment('plural', 'days')],
    },
    {
      // A plural inside a sentence, nested in another plural.
      code: message('{count, plural, one {Based on # answer over the last {days, plural, one {# day} other {# days}}} other {Based on # answers over the last {days, plural, one {# day} other {# days}}}}'),
      errors: [fragment('plural', 'days')],
    },
    {
      code: message('Until answers cite at least {minimum, plural, one {# document} other {# documents}}, we recommend preferring recent content.'),
      errors: [fragment('plural', 'minimum')],
    },
    {
      // Two plurals side by side in one sentence.
      code: message('{asks, plural, one {# ask} other {# asks}} this month, using {documents, plural, one {# document} other {# documents}}'),
      errors: [fragment('plural', 'asks')],
    },
    {
      // The count written outside its plural, even with no words beside it.
      code: message('<strong>{count}</strong> {count, plural, one {Scenario} other {Scenarios}}:'),
      errors: [fragment('plural', 'count')],
    },
    {
      // Words inside a tag beside the plural.
      code: message('<strong>Total:</strong> {count, plural, one {# item} other {# items}}'),
      errors: [fragment('plural', 'count')],
    },
    {
      code: message('Shared by {gender, select, female {her} male {him} other {them}}'),
      errors: [fragment('select', 'gender')],
    },
    {
      code: 'defineMessages({ a: { id: "a", defaultMessage: "{count} {count, plural, one {team member} other {team members}} selected", description: "d" } })',
      errors: [fragment('plural', 'count')],
    },
  ],
});
