class HubMilestonesService
  include AuditLogQueries

  # The firsts on a hub's road to paying, for the platform-admin hub page. Each is one earliest-row
  # query against the audit log, so the page doesn't need the full HubActivityService timeline;
  # the audit log keeps them reached after the source, member or integration is gone.
  def initialize(hub_id)
    @hub_id = hub_id.to_s
  end

  def milestones
    {
      source_added_at: source_added_at,
      second_editor_joined_at: second_editor_joined_at,
      messaging_connected_at: messaging_connected_at,
      converted_to_paid_at: converted_to_paid_at
    }.transform_values { |value| audit_time(value)&.iso8601 }
  end

  private

  attr_reader :hub_id

  def source_added_at
    audit_value(
      "SELECT MIN((new_data->>'created_at')::timestamp) FROM audit.sources_log
       WHERE operation = 'INSERT' AND new_data->>'hub_id' = ?
       AND COALESCE(new_data->>'preloaded', 'false') = 'false'",
      hub_id
    )
  end

  # The first membership is the creator's own (HubMembership#set_admin_for_first_member), so team
  # growth starts at the second.
  def second_editor_joined_at
    audit_value(
      "SELECT (new_data->>'created_at')::timestamp FROM audit.hub_memberships_log
       WHERE operation = 'INSERT' AND new_data->>'hub_id' = ?
       ORDER BY (new_data->>'created_at')::timestamp OFFSET 1 LIMIT 1",
      hub_id
    )
  end

  def messaging_connected_at
    audit_value(
      "SELECT MIN((new_data->>'created_at')::timestamp) FROM audit.messaging_integrations_log
       WHERE operation = 'INSERT' AND new_data->>'hub_id' = ?",
      hub_id
    )
  end

  def converted_to_paid_at
    free_plans = HubLifecycleService::FREE_PLAN_LABELS.map { |label| Hub.plans.fetch(label).to_s }
    audit_value(
      "SELECT MIN((new_data->>'updated_at')::timestamp) FROM audit.hubs_log
       WHERE operation = 'UPDATE' AND new_data->>'id' = ?
       AND old_data->>'plan' IN (?) AND new_data->>'plan' NOT IN (?)",
      hub_id, free_plans, free_plans
    )
  end
end
