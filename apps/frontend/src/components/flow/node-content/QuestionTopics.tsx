import { FormattedMessage } from "react-intl";

import type { Message } from "@customTypes/message";

import styles from "./NodeContent.module.css";
import NodeContentTitle from "./NodeContentTitle";

type QuestionTopicsProps = {
  metadata: Message['metadata'];
};

const QuestionTopics = ({ metadata }: QuestionTopicsProps) => {
  return (
    <>
      <NodeContentTitle iconId="filter">
        <FormattedMessage
          id="questionTopics.nodeTitle"
          defaultMessage="Searching documents on the question’s topics"
          description="Title of a conversation flow step where the chatbot first searches only the documents that share a topic with the end-user’s question"
          tagName="span"
        />
      </NodeContentTitle>
      <div className={styles.nodeContent}>
        <dl>
          <div>
            <FormattedMessage
              id="global.topics"
              defaultMessage="Topics"
              description="Label for the topics from a message or document"
              tagName="dt"
            />
            <dd>{metadata.question_topics_searched?.join(", ")}</dd>
          </div>
        </dl>
        <br />
        { metadata.question_topics_answered ?
          <FormattedMessage
            id="questionTopics.answered"
            defaultMessage="The chatbot answered using documents on these topics."
            description="Shown when the chatbot’s answer came from the documents that share a topic with the end-user’s question"
            tagName="p"
          />
          :
          <FormattedMessage
            id="questionTopics.fellBack"
            defaultMessage="Documents on these topics didn’t answer the question, so the chatbot searched all documents."
            description="Shown when the documents sharing a topic with the end-user’s question gave no good answer, so the chatbot searched every document instead"
            tagName="p"
          />
        }
      </div>
    </>
  );
};

export default QuestionTopics;
