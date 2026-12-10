require "rails_helper"

RSpec.describe UserActivityService, type: :service do
  let(:user) { create(:user, email: "ana@example.com") }

  def timeline = UserActivityService.new(user).timeline

  def types = timeline.map { |event| event["type"] }

  def find(type) = timeline.find { |event| event["type"] == type }

  describe "account events" do
    it "includes the account's creation" do
      expect(find("account_created")).to include("at" => user.created_at.iso8601, "hub" => nil)
    end

    it "falls back to the account's own date when it predates the audit log" do
      ActiveRecord::Base.connection.execute("DELETE FROM audit.users_log WHERE new_data->>'id' = '#{user.id.to_i}'")

      expect(find("account_created")["at"]).to eq(user.created_at.iso8601)
    end

    it "counts only the first email confirmation, not a reconfirmation after an email change" do
      unconfirmed = create(:user, confirmed_at: nil)
      unconfirmed.confirm
      unconfirmed.update!(confirmed_at: 1.minute.from_now)

      expect(UserActivityService.new(unconfirmed).timeline.count { |event| event["type"] == "email_confirmed" }).to eq(1)
    end

    it "describes an email change" do
      user.skip_reconfirmation!
      user.update!(email: "ana.new@example.com")

      expect(find("email_changed")["detail"]).to eq("ana@example.com → ana.new@example.com")
    end

    it "includes password resets, password changes, locks and unlocks" do
      user.send_reset_password_instructions
      user.update!(password: "n3w-Password!", password_confirmation: "n3w-Password!")
      user.lock_access!(send_instructions: false)
      user.unlock_access!

      expect(types).to include("password_reset_requested", "password_changed", "account_locked", "account_unlocked")
    end

    it "includes write access being granted and revoked" do
      user.update!(admin_write_access: true)
      user.update!(admin_write_access: false)

      expect(types).to include("write_access_granted", "write_access_revoked")
    end
  end

  describe "membership events" do
    let(:hub) { create(:hub, name: "Newsroom") }

    # The first member becomes admin whatever role they asked for.
    before { create(:hub_membership, hub: hub) }

    it "follows a request to join through approval, a role change and removal" do
      membership = create(:hub_membership, hub: hub, user: user, approved: false, role: :editor)
      membership.update!(approved: true)
      membership.update!(role: :admin)
      membership.destroy!

      expect(types).to include("hub_join_requested", "hub_join_approved", "hub_membership_removed")
      expect(find("hub_role_changed")).to include("detail" => "editor → admin", "hub" => {"id" => hub.id, "name" => "Newsroom", "deleted" => false})
    end

    it "names the role of a membership created already approved" do
      create(:hub_membership, hub: hub, user: user, approved: true, role: :editor)

      expect(find("hub_joined")["detail"]).to eq("editor")
    end
  end

  describe "invitation events" do
    let(:hub) { create(:hub) }

    it "includes invitations sent, accepted and cancelled" do
      create(:hub_invitation, hub: hub, email: user.email, role: :editor).accept!(user)
      create(:hub_invitation, email: user.email).destroy!

      expect(find("invited")["detail"]).to eq("editor")
      expect(types).to include("invitation_accepted", "invitation_cancelled")
    end

    it "includes invitations sent to an address the account had before" do
      create(:hub_invitation, hub: hub, email: user.email)
      user.skip_reconfirmation!
      user.update!(email: "ana.new@example.com")

      expect(types).to include("invited")
    end
  end

  describe "a deleted hub" do
    it "shows one hub_deleted event, named from the audit log, instead of a removal per row" do
      hub = create(:hub, name: "Closed newsroom", plan: :free)
      create(:hub_invitation, hub: hub, email: user.email)
      create(:hub_membership, hub: hub, user: user)
      hub.destroy!

      deleted = timeline.select { |event| event["type"] == "hub_deleted" }

      expect(deleted.size).to eq(1)
      expect(deleted.first["hub"]).to eq("id" => hub.id, "name" => "Closed newsroom", "deleted" => true)
      expect(types).not_to include("hub_membership_removed", "invitation_cancelled")
    end

    it "keeps a removal that happened before the hub was deleted, linking to the deleted hub" do
      hub = create(:hub, plan: :free)
      membership = create(:hub_membership, hub: hub, user: user)
      membership.destroy!
      # Rows in one transaction share log_timestamp, and a spec runs in one transaction.
      ActiveRecord::Base.connection.execute(ActiveRecord::Base.sanitize_sql([
        "UPDATE audit.hub_memberships_log SET log_timestamp = log_timestamp - interval '1 day' WHERE operation = 'DELETE' AND old_data->>'id' = ?",
        membership.id.to_s
      ]))
      hub.destroy!

      removed = find("hub_membership_removed")
      expect(removed["hub"]).to include("deleted" => true)
      expect(types).not_to include("hub_deleted")
    end
  end

  it "links the actor who made a change while they still exist" do
    actor = create(:user)
    ActiveRecord::Base.transaction do
      ActiveRecord::Base.connection.execute(ActiveRecord::Base.sanitize_sql(["SET LOCAL audit.current_user_id = ?", actor.id.to_s]))
      user.update!(admin_write_access: true)
    end

    expect(find("write_access_granted")).to include("actor_id" => actor.id, "actor_email" => actor.email)
  end

  it "sorts events newest first" do
    travel_to(1.day.from_now) { create(:hub_membership, user: user) }

    expect(types.first).to eq("hub_joined")
    expect(types.last).to eq("account_created")
  end
end
