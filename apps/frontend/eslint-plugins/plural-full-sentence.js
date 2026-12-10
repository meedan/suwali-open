// A plural or select that covers only part of a sentence leaves the rest untranslatable by count: other languages
// inflect the verb, article or adjective too. Each branch repeats the full sentence instead:
//   "{days, plural, one {# day left on your free trial} other {# days left on your free trial}}"
// Short labels pass when only other values and punctuation sit beside it: "{hub} ({count, plural, …})".
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';

import { messageTextVisitors } from './message-text.js';

const isBranching = element => element.type === TYPE.plural || element.type === TYPE.select;

const hasWords = elements =>
  elements.some(element =>
    (element.type === TYPE.literal && /\p{L}/u.test(element.value)) ||
    (element.type === TYPE.tag && hasWords(element.children)));

const usesVariable = (elements, name) =>
  elements.some(element =>
    (element.type === TYPE.tag ? usesVariable(element.children, name) : element.value === name && element.type !== TYPE.literal));

// Returns the first plural or select whose siblings make it a fragment, searching nested branches and tags too.
function findFragment(elements) {
  const branching = elements.filter(isBranching);
  const others = elements.filter(element => !isBranching(element));
  if (branching.length > 1) return branching[0];
  const [branch] = branching;
  if (branch && (hasWords(others) || usesVariable(others, branch.value))) return branch;

  for (const element of elements) {
    const children = isBranching(element)
      ? Object.values(element.options).map(option => option.value)
      : element.type === TYPE.tag ? [element.children] : [];
    for (const child of children) {
      const found = findFragment(child);
      if (found) return found;
    }
  }
  return null;
}

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Require each plural and select branch in a translation message to hold the full sentence',
    },
    messages: {
      fragment:
        'The {{type}} for {{name}} covers only part of the message. Repeat the full sentence in each branch, as in "{days, plural, one {# day left} other {# days left}}".',
    },
    schema: [],
  },
  create(context) {
    return messageTextVisitors((propName, node, text) => {
      if (propName !== 'defaultMessage') return;
      let elements;
      try {
        elements = parse(text);
      } catch {
        return; // npm run extract reports malformed messages
      }
      const fragment = findFragment(elements);
      if (fragment) {
        context.report({
          node,
          messageId: 'fragment',
          data: { type: fragment.type === TYPE.plural ? 'plural' : 'select', name: fragment.value },
        });
      }
    });
  },
};

export default rule;
