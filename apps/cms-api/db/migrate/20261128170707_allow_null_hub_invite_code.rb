class AllowNullHubInviteCode < ActiveRecord::Migration[7.1]
  # New hubs get no invite code now that invitations replace it; the column is dropped in a later release.
  def up
    change_column_null :hubs, :invite_code, true
  end

  # The previous release requires a code on every hub, so hubs created since get one before NOT NULL returns.
  def down
    select_values("SELECT id FROM hubs WHERE invite_code IS NULL").each do |hub_id|
      code = loop do
        candidate = SecureRandom.random_number(36**6).to_s(36).upcase.rjust(6, "0")
        taken = select_value(<<~SQL)
          SELECT 1 FROM hub_reserved_invite_codes WHERE code = #{quote(candidate)}
          UNION ALL SELECT 1 FROM hubs WHERE invite_code = #{quote(candidate)}
        SQL
        break candidate unless taken
      end
      execute "INSERT INTO hub_reserved_invite_codes (code, created_at, updated_at) VALUES (#{quote(code)}, NOW(), NOW())"
      execute "UPDATE hubs SET invite_code = #{quote(code)} WHERE id = #{hub_id.to_i}"
    end
    change_column_null :hubs, :invite_code, false
  end
end
