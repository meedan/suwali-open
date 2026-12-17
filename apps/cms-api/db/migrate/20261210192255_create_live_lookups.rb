class CreateLiveLookups < ActiveRecord::Migration[7.1]
  def up
    create_table :live_lookups do |t|
      t.references :hub, null: false, foreign_key: true
      t.string :name, null: false
      t.text :description, null: false
      t.string :source_label, null: false
      t.jsonb :request, null: false, default: {}
      t.jsonb :inputs, null: false, default: []
      t.jsonb :response, null: false, default: {}
      t.jsonb :secrets
      t.boolean :enabled, null: false, default: true

      t.timestamps
    end

    add_index :live_lookups, [:hub_id, :name], unique: true

    execute "SELECT audit.add_audit_trigger('public', 'live_lookups');"
  end

  def down
    drop_table :live_lookups
  end
end
