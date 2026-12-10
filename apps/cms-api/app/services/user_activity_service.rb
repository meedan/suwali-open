class UserActivityService
  include AuditLogQueries

  # users_log rows hold the whole user, password digest and tokens included, so select named fields only.
  # Updates are dated by log_timestamp, as in UserMilestonesService, since update_columns leaves updated_at behind.
  def initialize(user)
    @user = user
  end

  def timeline
    events = account_events + membership_events + invitation_events
    hubs = hubs_by_id(events.filter_map { |event| event["hub_id"] })
    users = audit_users(events.map { |event| event["actor_id"] })
    events = fold_hub_deletions(events, hubs)
    events.each do |event|
      actor = users[event["actor_id"]]
      event["actor_id"] = actor&.fetch(:id)
      event["actor_email"] = actor&.fetch(:email)
      hub = hubs[event.delete("hub_id")]
      event["hub"] = hub&.slice("id", "name", "deleted")
    end
    events.sort_by { |event| event["at"] }.reverse.map { |event| event.merge("at" => event["at"].iso8601) }
  end

  private

  attr_reader :user

  def event(type, row, detail: nil, hub_id: nil)
    {"type" => type, "at" => audit_time(row["at"]), "actor_id" => audit_actor_id(row), "detail" => detail, "hub_id" => hub_id&.to_i}
  end

  def account_events
    created = audit_rows(
      "SELECT (new_data->>'created_at')::timestamp AS at, log_user_id FROM audit.users_log
       WHERE operation = 'INSERT' AND new_data->>'id' = ? LIMIT 1",
      user.id.to_s
    ).first
    created_event = created ? event("account_created", created) : {"type" => "account_created", "at" => user.created_at, "actor_id" => nil, "detail" => nil, "hub_id" => nil}
    [created_event] + account_update_rows.flat_map { |row| account_update_events(row) }
  end

  def account_update_rows
    @account_update_rows ||= audit_rows(
      "SELECT log_timestamp AT TIME ZONE 'UTC' AS at, log_user_id,
              old_data->>'email' AS old_email, new_data->>'email' AS new_email,
              old_data->>'confirmed_at' AS old_confirmed_at, new_data->>'confirmed_at' AS new_confirmed_at,
              old_data->>'reset_password_sent_at' AS old_reset_sent_at, new_data->>'reset_password_sent_at' AS new_reset_sent_at,
              old_data->>'password_changed_at' AS old_password_changed_at, new_data->>'password_changed_at' AS new_password_changed_at,
              old_data->>'locked_at' AS old_locked_at, new_data->>'locked_at' AS new_locked_at,
              old_data->>'admin_write_access' AS old_write_access, new_data->>'admin_write_access' AS new_write_access
       FROM audit.users_log
       WHERE operation = 'UPDATE' AND new_data->>'id' = ?
       AND (old_data->>'email' IS DISTINCT FROM new_data->>'email'
         OR old_data->>'confirmed_at' IS DISTINCT FROM new_data->>'confirmed_at'
         OR old_data->>'reset_password_sent_at' IS DISTINCT FROM new_data->>'reset_password_sent_at'
         OR old_data->>'password_changed_at' IS DISTINCT FROM new_data->>'password_changed_at'
         OR old_data->>'locked_at' IS DISTINCT FROM new_data->>'locked_at'
         OR old_data->>'admin_write_access' IS DISTINCT FROM new_data->>'admin_write_access')
       ORDER BY log_timestamp DESC
       LIMIT ?",
      user.id.to_s, MAX_ROWS_PER_QUERY
    ).to_a
  end

  # Reconfirming a changed email sets confirmed_at again, so only the first confirmation counts.
  def account_update_events(row)
    events = []
    events << event("email_changed", row, detail: "#{row["old_email"]} → #{row["new_email"]}") if row["old_email"] != row["new_email"]
    events << event("email_confirmed", row) if row["old_confirmed_at"].nil? && row["new_confirmed_at"]
    events << event("password_reset_requested", row) if row["new_reset_sent_at"] && row["new_reset_sent_at"] != row["old_reset_sent_at"]
    events << event("password_changed", row) if row["new_password_changed_at"] && row["new_password_changed_at"] != row["old_password_changed_at"]
    events << event("account_locked", row) if row["old_locked_at"].nil? && row["new_locked_at"]
    events << event("account_unlocked", row) if row["old_locked_at"] && row["new_locked_at"].nil?
    if row["old_write_access"] != row["new_write_access"]
      events << event((row["new_write_access"] == "true") ? "write_access_granted" : "write_access_revoked", row)
    end
    events
  end

  def membership_events
    inserted = audit_rows(
      "SELECT (new_data->>'created_at')::timestamp AS at, log_user_id, new_data->>'hub_id' AS hub_id,
              new_data->>'approved' AS approved, (new_data->>'role')::int AS role
       FROM audit.hub_memberships_log
       WHERE operation = 'INSERT' AND new_data->>'user_id' = ?
       ORDER BY (new_data->>'created_at')::timestamp DESC
       LIMIT ?",
      user.id.to_s, MAX_ROWS_PER_QUERY
    )
    updated = audit_rows(
      "SELECT log_timestamp AT TIME ZONE 'UTC' AS at, log_user_id, new_data->>'hub_id' AS hub_id,
              old_data->>'approved' AS old_approved, new_data->>'approved' AS new_approved,
              (old_data->>'role')::int AS old_role, (new_data->>'role')::int AS new_role
       FROM audit.hub_memberships_log
       WHERE operation = 'UPDATE' AND new_data->>'user_id' = ?
       AND (old_data->>'approved' IS DISTINCT FROM new_data->>'approved' OR old_data->>'role' IS DISTINCT FROM new_data->>'role')
       ORDER BY log_timestamp DESC
       LIMIT ?",
      user.id.to_s, MAX_ROWS_PER_QUERY
    )
    deleted = audit_rows(
      "SELECT log_timestamp AS at, log_user_id, old_data->>'hub_id' AS hub_id
       FROM audit.hub_memberships_log
       WHERE operation = 'DELETE' AND old_data->>'user_id' = ?
       ORDER BY log_timestamp DESC
       LIMIT ?",
      user.id.to_s, MAX_ROWS_PER_QUERY
    )

    inserted.map { |row|
      if row["approved"] == "true"
        event("hub_joined", row, detail: role_name(row["role"]), hub_id: row["hub_id"])
      else
        event("hub_join_requested", row, hub_id: row["hub_id"])
      end
    } + updated.flat_map { |row|
      events = []
      events << event("hub_join_approved", row, hub_id: row["hub_id"]) if row["old_approved"] == "false" && row["new_approved"] == "true"
      if row["old_role"] != row["new_role"]
        events << event("hub_role_changed", row, detail: "#{role_name(row["old_role"])} → #{role_name(row["new_role"])}", hub_id: row["hub_id"])
      end
      events
    } + deleted.map { |row| event("hub_membership_removed", row, hub_id: row["hub_id"]) }
  end

  # Matches every address the account has had, so invitations sent before an email change still show.
  def invitation_events
    emails = ([user.email] + account_update_rows.map { |row| row["old_email"] }).compact.map(&:downcase).uniq
    sent = audit_rows(
      "SELECT (new_data->>'created_at')::timestamp AS at, log_user_id, new_data->>'hub_id' AS hub_id, (new_data->>'role')::int AS role
       FROM audit.hub_invitations_log
       WHERE operation = 'INSERT' AND new_data->>'email' IN (?)
       ORDER BY (new_data->>'created_at')::timestamp DESC
       LIMIT ?",
      emails, MAX_ROWS_PER_QUERY
    )
    accepted = audit_rows(
      "SELECT log_timestamp AT TIME ZONE 'UTC' AS at, log_user_id, new_data->>'hub_id' AS hub_id
       FROM audit.hub_invitations_log
       WHERE operation = 'UPDATE' AND new_data->>'email' IN (?)
       AND old_data->>'accepted_at' IS NULL AND new_data->>'accepted_at' IS NOT NULL
       ORDER BY log_timestamp DESC
       LIMIT ?",
      emails, MAX_ROWS_PER_QUERY
    )
    cancelled = audit_rows(
      "SELECT log_timestamp AS at, log_user_id, old_data->>'hub_id' AS hub_id
       FROM audit.hub_invitations_log
       WHERE operation = 'DELETE' AND old_data->>'email' IN (?) AND old_data->>'accepted_at' IS NULL
       ORDER BY log_timestamp DESC
       LIMIT ?",
      emails, MAX_ROWS_PER_QUERY
    )

    sent.map { |row| event("invited", row, detail: role_name(row["role"]), hub_id: row["hub_id"]) } +
      accepted.map { |row| event("invitation_accepted", row, hub_id: row["hub_id"]) } +
      cancelled.map { |row| event("invitation_cancelled", row, hub_id: row["hub_id"]) }
  end

  # Deleting a hub destroys its memberships and invitations in the same transaction, so their audit rows
  # share the hub's own DELETE log_timestamp. Those become one hub_deleted event instead of a removal each.
  # Relies on HubDeletionWorker's single hub.destroy!; batching that deletion would silently stop the folding.
  def fold_hub_deletions(events, hubs)
    folded = Set.new
    events.filter_map do |event|
      hub = hubs[event["hub_id"]]
      next event unless %w[hub_membership_removed invitation_cancelled].include?(event["type"]) && hub&.dig("deleted_at") == event["at"]
      next if folded.include?(hub["id"])

      folded << hub["id"]
      event.merge("type" => "hub_deleted")
    end
  end

  # Current hubs by name; deleted ones by the name in their audit DELETE row, or none if that predates the audit log.
  def hubs_by_id(hub_ids)
    ids = hub_ids.uniq
    return {} if ids.empty?

    current = Hub.where(id: ids).pluck(:id, :name).to_h
    missing = ids - current.keys
    deleted = missing.empty? ? {} : audit_rows(
      "SELECT DISTINCT ON (old_data->>'id') old_data->>'id' AS id, old_data->>'name' AS name, log_timestamp AS deleted_at
       FROM audit.hubs_log WHERE operation = 'DELETE' AND old_data->>'id' IN (?)
       ORDER BY old_data->>'id', log_timestamp DESC",
      missing.map(&:to_s)
    ).to_h { |row| [row["id"].to_i, row] }
    ids.index_with do |id|
      if current.key?(id)
        {"id" => id, "name" => current[id], "deleted" => false}
      else
        {"id" => id, "name" => deleted.dig(id, "name"), "deleted" => true, "deleted_at" => audit_time(deleted.dig(id, "deleted_at"))}
      end
    end
  end

  def role_name(value)
    value && HubMembership.roles.key(value.to_i)
  end
end
