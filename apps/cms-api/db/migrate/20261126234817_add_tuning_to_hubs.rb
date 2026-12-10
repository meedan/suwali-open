class AddTuningToHubs < ActiveRecord::Migration[7.1]
  def change
    add_column :hubs, :tuning, :jsonb, default: {}, null: false
  end
end
