# Totals for reporting on the platform's reach. Unlike PlatformStatisticsService's global_counts, which
# count what exists now, these include hubs and end-users that were since deleted, read back from the
# audit log. Without a period every total is all time.
class PlatformTotalsService
  include AuditLogQueries

  def initialize(from: nil, to: nil)
    @from = from
    @to = to
    @range = (from || Time.zone.at(0))..(to || Time.current)
  end

  # Hubs created in the period, split by whether they still exist
  def hubs
    dates = HubLifecycleService.new.creation_dates
    active = dates[:active].count { |date| @range.cover?(date) }
    deleted = dates[:deleted].count { |date| date && @range.cover?(date) }
    {created: active + deleted, active: active, deleted: deleted}
  end

  # Organizations outlive their hubs, so the table holds every one ever created
  def organizations
    created = Organization.where(created_at: @range)
    {created: created.count, active: created.where(id: Hub.select(:organization_id)).count}
  end

  # End-users by their first message: the live table, plus the conversations they started in hubs deleted
  # since the audit log began. Ids are never reused, so a person seen in both is counted once. Trusted
  # end-users an admin added who never messaged have no first message, so they aren't counted.
  def end_users
    counts = audit_rows(<<~SQL, @range.begin, @range.end).to_h { |row| [row["platform"].to_i, row["count"].to_i] }
      SELECT platform, COUNT(*) AS count FROM (
        SELECT id, MIN(platform) AS platform, MIN(first_contact_at) AS first_contact_at FROM (
          SELECT id, platform, first_message_at AS first_contact_at FROM external_users WHERE first_message_at IS NOT NULL
          UNION ALL
          SELECT (new_data->>'participant_id')::bigint, (new_data->>'platform')::int, (new_data->>'created_at')::timestamp
          FROM audit.conversations_log
          WHERE operation = 'INSERT' AND new_data->>'participant_type' = 'ExternalUser'
        ) seen
        GROUP BY id
      ) first_contacts
      WHERE first_contact_at BETWEEN ? AND ?
      GROUP BY platform
    SQL
    by_platform = counts.transform_keys { |value| AppInfo::PLATFORMS.key(value).to_s }
    {total: by_platform.values.sum, by_platform: by_platform}
  end

  # End-users who messaged in a period that ends now, read from their last message. Deleted hubs' end-users
  # aren't included: finding their messages means scanning the message audit log, which grows without bound.
  def end_users_reached
    return nil if @from.nil? || @to

    by_platform = ExternalUser.messaged_since(@from).group(:platform).count
    {total: by_platform.values.sum, by_platform: by_platform}
  end

  # Questions end-users asked in the period, as the weekly Questions chart counts them. Hubs that still exist
  # only: deleted hubs' messages are only in the message audit log, which grows without bound.
  def questions
    answered = Message.external_with_bot_answer_verdict
      .where("messages.created_at": @range)
      .group("bot_reply.answered")
      .count
    {total: answered.values.sum, answered: answered[true].to_i, unanswered: answered[false].to_i}
  end

  # Every message end-users sent in the period, greetings and contributions included. Hubs that still exist only.
  def end_user_messages
    Message.from_end_users.where(created_at: @range).count
  end

  # Deleted hubs' end-users before this are gone for good
  def counted_since
    audit_time(audit_value("SELECT MIN(log_timestamp) FROM audit.conversations_log"))
  end
end
