class CreateHubInvitations < ActiveRecord::Migration[7.1]
  def up
    create_table :hub_invitations do |t|
      t.references :hub, null: false, foreign_key: true
      t.references :invited_by, foreign_key: {to_table: :users, on_delete: :nullify}
      t.string :email, null: false
      t.integer :role, null: false, default: 1
      t.string :token_digest, null: false
      t.datetime :expires_at, null: false
      t.datetime :accepted_at

      t.timestamps
    end

    add_index :hub_invitations, :token_digest, unique: true
    # Expired invitations still count: inviting the same email again renews the open one.
    add_index :hub_invitations, [:hub_id, :email], unique: true, where: "accepted_at IS NULL",
      name: "index_hub_invitations_one_open_per_hub_email"

    execute "SELECT audit.add_audit_trigger('public', 'hub_invitations');"
  end

  def down
    drop_table :hub_invitations
  end
end
