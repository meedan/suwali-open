import { useState } from 'react';
import { defineMessages, FormattedMessage, useIntl } from 'react-intl';
import { useQueryClient } from '@tanstack/react-query';

import { type AdminHubFeatureFlag, updateAdminHub } from '@services/AdminService';

import { useToast } from '@hooks/useToast';

import Checkbox from '@ui-components/input/Checkbox';

import { Can } from '@components/Can';

import styles from './HubDetails.module.css';

const messages = defineMessages({
  success: {
    id: 'admin.hubFeatureFlags.success',
    defaultMessage: 'Feature flag updated.',
    description: 'Toast shown when a hub feature flag is successfully turned on or off',
  },
  error: {
    id: 'admin.hubFeatureFlags.error',
    defaultMessage: 'Failed to update feature flag. Please try again.',
    description: 'Toast shown when turning a hub feature flag on or off fails',
  },
});

type Props = {
  hubId: number;
  flags: AdminHubFeatureFlag[];
};

const HubFeatureFlags = ({ hubId, flags }: Props) => {
  const intl = useIntl();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);

  const handleChange = async (name: string, enabled: boolean) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await updateAdminHub(hubId, { allowed_features: { [name]: enabled } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['/admin/hubs', String(hubId)] }),
        queryClient.invalidateQueries({ queryKey: [`/hubs/${hubId}`] }),
      ]);
      toast('success', intl.formatMessage(messages.success));
    } catch {
      toast('error', intl.formatMessage(messages.error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section>
      <FormattedMessage
        id="admin.hubFeatureFlags.title"
        defaultMessage="Feature flags"
        description="Title for the section on the hub detail page listing the feature flags a write platform admin can turn on or off"
        tagName="h2"
      />
      <div className={styles.featureFlags}>
        {flags.map(flag => (
          <Can key={flag.name} action="IS_WRITE_ADMIN" mode="disable">
            <Checkbox
              id={`feature-flag-${flag.name}`}
              label={flag.name}
              helpContent={flag.description}
              value={flag.name}
              checked={flag.enabled}
              disabled={submitting}
              onChange={(e) => void handleChange(flag.name, e.target.checked)}
            />
          </Can>
        ))}
      </div>
    </section>
  );
};

export default HubFeatureFlags;
