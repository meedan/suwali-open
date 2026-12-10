class AddExternalUserInsertIndexToConversationsLog < ActiveRecord::Migration[7.1]
  disable_ddl_transaction!

  def change
    add_index "audit.conversations_log", "(new_data->>'participant_type')", name: "conversations_log_inserted_participant_type_idx", where: "operation = 'INSERT'", algorithm: :concurrently
  end
end
