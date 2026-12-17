class RedactPlaintextCredentialsInMessagingIntegrationsAuditLog < ActiveRecord::Migration[7.1]
  def up
    execute <<~SQL
      UPDATE audit.messaging_integrations_log
      SET old_data = CASE WHEN #{plaintext("old_data")} THEN #{redacted("old_data")} ELSE old_data END,
          new_data = CASE WHEN #{plaintext("new_data")} THEN #{redacted("new_data")} ELSE new_data END
      WHERE #{plaintext("old_data")} OR #{plaintext("new_data")}
    SQL
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end

  private

  def plaintext(column)
    credentials = "(#{column}->'credentials')"
    encrypted = "#{credentials} ? 'p'"
    "(jsonb_typeof(#{credentials}) = 'object' AND NOT #{encrypted})"
  end

  def redacted(column)
    "jsonb_set(#{column}, '{credentials}', '\"[FILTERED]\"')"
  end
end
