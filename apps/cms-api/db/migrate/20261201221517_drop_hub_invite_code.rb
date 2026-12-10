class DropHubInviteCode < ActiveRecord::Migration[7.1]
  # Rolling back restores the schema only; the codes themselves are gone.
  def change
    remove_index :hubs, :invite_code, unique: true
    remove_column :hubs, :invite_code, :string

    drop_table :hub_reserved_invite_codes do |t|
      t.string :code, null: false
      t.timestamps
      t.index :code, unique: true
    end
  end
end
