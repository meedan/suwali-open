// Punctuation written beside a translated message, as in <FormattedMessage … />: {value}, is left out of the
// translation. Languages space and order it differently (French writes "Rôle :"), so the label, its punctuation and
// its value belong in one message: defaultMessage="<strong>Role:</strong> {role}".
//
// suwali/no-hardcoded-ui-text skips text with no letters in it, which is how these got through.

// Only punctuation and spaces, with at least one punctuation mark
const isPunctuationOnly = text => /\S/.test(text) && /^[\s:;,.!?…()[\]/–—-]+$/u.test(text);

const isMessageElement = node =>
  node?.type === 'JSXElement' &&
  node.openingElement.name.type === 'JSXIdentifier' &&
  node.openingElement.name.name === 'FormattedMessage';

const isFormatMessageCall = node => {
  if (node?.type !== 'CallExpression') return false;
  const { callee } = node;
  if (callee.type === 'Identifier') return callee.name === 'formatMessage';
  return callee.type === 'MemberExpression' && !callee.computed && callee.property.name === 'formatMessage';
};

const isBlank = child => child.type === 'JSXText' && !/\S/.test(child.value);

// A message, a {formatMessage(…)} expression, or an element such as <strong> that holds only one of those
const isTranslated = node => {
  if (!node) return false;
  if (isMessageElement(node)) return true;
  if (node.type === 'JSXExpressionContainer') return isFormatMessageCall(node.expression);
  if (node.type !== 'JSXElement') return false;
  const children = node.children.filter(child => !isBlank(child));
  return children.length === 1 && isTranslated(children[0]);
};

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow punctuation written beside a translated message instead of inside it',
    },
    messages: {
      outside:
        'Punctuation "{{text}}" is outside the translated message beside it. Put it in the message, with any value as a placeholder: defaultMessage="<strong>Role:</strong> {role}".',
      joined:
        'Punctuation "{{text}}" joins a translated message to other text. Write one message with placeholders instead, so translators can place the punctuation.',
    },
    schema: [],
  },
  create(context) {
    return {
      JSXText(node) {
        if (!isPunctuationOnly(node.value)) return;
        const siblings = node.parent.children.filter(child => child === node || !isBlank(child));
        const index = siblings.indexOf(node);
        if (isTranslated(siblings[index - 1]) || isTranslated(siblings[index + 1])) {
          context.report({ node, messageId: 'outside', data: { text: node.value.trim() } });
        }
      },
      TemplateLiteral(node) {
        node.quasis.forEach((quasi, index) => {
          const text = quasi.value.cooked ?? '';
          if (!isPunctuationOnly(text)) return;
          // A quasi sits between expressions index - 1 and index
          if (isFormatMessageCall(node.expressions[index - 1]) || isFormatMessageCall(node.expressions[index])) {
            context.report({ node: quasi, messageId: 'joined', data: { text: text.trim() } });
          }
        });
      },
    };
  },
};

export default rule;
