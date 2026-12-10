# log_user_id comes from the request's audit.current_user_id; it's null for background jobs, console use
# and rows older than the audit log.
module AuditLogQueries
  # Timeline queries are ordered newest first and capped, so a long history can't return an unbounded result.
  MAX_ROWS_PER_QUERY = 1000

  private

  def audit_rows(sql, *binds)
    ActiveRecord::Base.connection.execute(ActiveRecord::Base.sanitize_sql([sql, *binds]))
  end

  def audit_value(sql, *binds)
    ActiveRecord::Base.connection.select_value(ActiveRecord::Base.sanitize_sql([sql, *binds]))
  end

  def audit_time(value)
    value && ActiveRecord::Type::DateTime.new.cast(value).in_time_zone
  end

  def audit_actor_id(row)
    row["log_user_id"]&.to_i
  end

  # {user_id => {id:, email:}}. The id is kept only while the user exists, so callers can link to their
  # page; a deleted user's email comes from the audit row that created them.
  def audit_users(user_ids)
    ids = user_ids.compact.uniq
    return {} if ids.empty?

    current = User.where(id: ids).pluck(:id, :email).to_h
    missing = ids - current.keys
    deleted = missing.empty? ? {} : audit_rows(
      "SELECT DISTINCT ON (new_data->>'id') new_data->>'id' AS user_id, new_data->>'email' AS email
       FROM audit.users_log WHERE operation = 'INSERT' AND new_data->>'id' IN (?)
       ORDER BY new_data->>'id', log_timestamp DESC",
      missing.map(&:to_s)
    ).to_h { |row| [row["user_id"].to_i, row["email"]] }
    ids.index_with { |id| current.key?(id) ? {id: id, email: current[id]} : {id: nil, email: deleted[id]} }
  end
end
