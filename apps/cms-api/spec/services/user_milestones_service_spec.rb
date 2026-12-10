require "rails_helper"

RSpec.describe UserMilestonesService, type: :service do
  let(:account_created_at) { Time.zone.parse("2026-11-10 09:00") }
  let!(:user) { travel_to(account_created_at) { create(:user, email: "ana@example.com") } }

  def milestones = UserMilestonesService.new(user).milestones

  it "reports account creation and email confirmation" do
    expect(milestones).to include(account_created_at: account_created_at.iso8601, email_confirmed_at: user.confirmed_at.iso8601)
  end

  describe "invited_at" do
    it "is the first invitation when one came before the account" do
      travel_to(account_created_at - 3.days) { create(:hub_invitation, email: user.email) }
      travel_to(account_created_at - 1.day) { create(:hub_invitation, email: user.email) }

      expect(milestones[:invited_at]).to eq((account_created_at - 3.days).iso8601)
    end

    it "is empty when the only invitations came after the account existed" do
      travel_to(account_created_at + 1.day) { create(:hub_invitation, email: user.email) }

      expect(milestones[:invited_at]).to be_nil
    end
  end

  describe "joined_hub_at" do
    it "is when an admin approved a request to join, not when it was made" do
      membership = travel_to(account_created_at + 1.day) { create(:hub_membership, user: user, approved: false) }
      membership.update!(approved: true)
      # The audit trigger stamps rows with the database clock, which travel_to doesn't move.
      ActiveRecord::Base.connection.execute(ActiveRecord::Base.sanitize_sql([
        "UPDATE audit.hub_memberships_log SET log_timestamp = ? WHERE operation = 'UPDATE' AND new_data->>'id' = ?",
        account_created_at + 4.days, membership.id.to_s
      ]))

      expect(milestones[:joined_hub_at]).to eq((account_created_at + 4.days).iso8601)
    end

    it "is when a membership was created already approved, such as through an invitation" do
      travel_to(account_created_at + 2.days) { create(:hub_membership, user: user, approved: true) }

      expect(milestones[:joined_hub_at]).to eq((account_created_at + 2.days).iso8601)
    end

    it "falls back to the membership's own date when it predates the audit log" do
      membership = travel_to(account_created_at + 2.days) { create(:hub_membership, user: user, approved: true) }
      ActiveRecord::Base.connection.execute("DELETE FROM audit.hub_memberships_log WHERE new_data->>'user_id' = '#{user.id.to_i}'")

      expect(milestones[:joined_hub_at]).to eq(membership.created_at.iso8601)
    end

    it "is empty while every membership is still waiting for approval" do
      create(:hub_membership, user: user, approved: false)

      expect(milestones[:joined_hub_at]).to be_nil
    end
  end

  describe "asked_chatbot_at" do
    it "is the user's first message in their own internal conversations" do
      conversation = create(:conversation, participant: user)
      travel_to(account_created_at + 5.days) { create(:message, :outgoing, conversation: conversation) }
      travel_to(account_created_at + 6.days) { create(:message, :incoming, conversation: conversation) }
      travel_to(account_created_at + 7.days) { create(:message, :incoming, conversation: conversation) }
      travel_to(account_created_at + 1.day) { create(:message, :incoming, conversation: create(:conversation)) }

      expect(milestones[:asked_chatbot_at]).to eq((account_created_at + 6.days).iso8601)
    end

    it "is empty before they have asked anything" do
      expect(milestones[:asked_chatbot_at]).to be_nil
    end
  end
end
