class AddUserActivityIndexesToAuditTables < ActiveRecord::Migration[7.1]
  disable_ddl_transaction!

  def change
    add_index "audit.users_log", "(new_data->>'id')", name: "users_log_updated_id_idx", where: "operation = 'UPDATE'", algorithm: :concurrently

    add_index "audit.hub_memberships_log", "(new_data->>'user_id')", name: "hub_memberships_log_new_user_id_idx", where: "operation IN ('INSERT', 'UPDATE')", algorithm: :concurrently
    add_index "audit.hub_memberships_log", "(old_data->>'user_id')", name: "hub_memberships_log_deleted_user_id_idx", where: "operation = 'DELETE'", algorithm: :concurrently

    add_index "audit.hub_invitations_log", "(new_data->>'email')", name: "hub_invitations_log_new_email_idx", where: "operation IN ('INSERT', 'UPDATE')", algorithm: :concurrently
    add_index "audit.hub_invitations_log", "(old_data->>'email')", name: "hub_invitations_log_deleted_email_idx", where: "operation = 'DELETE'", algorithm: :concurrently
  end
end
