require "rails_helper"

RSpec.describe PlatformTotalsService, type: :service do
  # Other spec files truncate tables, which leaves audit rows behind; clear them so the counts here are exact
  before do
    ActiveRecord::Base.connection.execute("TRUNCATE audit.hubs_log, audit.conversations_log")
  end

  describe "#end_users" do
    it "counts end-users by platform, including those of deleted hubs" do
      kept = create(:external_user, platform: :telegram)
      create(:conversation, :external, hub: kept.hub, participant: kept)
      gone_hub = create(:hub, plan: :free)
      gone = create(:external_user, hub: gone_hub, platform: :whatsapp, external_id: "gone")
      create(:conversation, :external, hub: gone_hub, participant: gone, platform: :whatsapp)
      gone_hub.destroy!

      totals = described_class.new.end_users

      expect(totals).to eq(total: 2, by_platform: {"telegram" => 1, "whatsapp" => 1})
    end

    it "counts an end-user in both the live table and the audit log once, by their first contact" do
      user = create(:external_user, created_at: 3.days.ago, first_message_at: 3.days.ago)
      create(:conversation, :external, hub: user.hub, participant: user, created_at: 3.days.ago)

      expect(described_class.new.end_users[:total]).to eq(1)
      expect(described_class.new(from: 1.day.ago).end_users[:total]).to eq(0)
    end

    it "leaves out trusted end-users an admin added who never messaged" do
      create(:external_user, trusted_user: true, first_message_at: nil, last_message_at: nil, messages_count: 0)

      expect(described_class.new.end_users[:total]).to eq(0)
    end

    it "leaves out editors' internal conversations" do
      create(:conversation)

      expect(described_class.new.end_users[:total]).to eq(0)
    end
  end

  describe "#end_users_reached" do
    it "counts end-users of live hubs who messaged since the period began, by platform" do
      create(:external_user, platform: :telegram, last_message_at: 2.days.ago)
      create(:external_user, platform: :whatsapp, external_id: "older", last_message_at: 2.months.ago)

      expect(described_class.new(from: 1.month.ago).end_users_reached).to eq(total: 1, by_platform: {"telegram" => 1})
    end

    it "is only given for a period that ends now" do
      expect(described_class.new.end_users_reached).to be_nil
      expect(described_class.new(from: 2.months.ago, to: 1.month.ago).end_users_reached).to be_nil
    end
  end

  describe "#questions" do
    def question(answered:, at: 2.days.ago, external: true)
      incoming = create(:message, :incoming, created_at: at, external_id: external ? SecureRandom.hex : nil)
      create(:message, :outgoing, reply_to_id: incoming.id, answered: answered, created_at: at + 1.minute)
    end

    it "counts end-users' questions the chatbot gave a verdict on, split by whether it answered" do
      question(answered: true)
      question(answered: true)
      question(answered: false)
      question(answered: nil)
      question(answered: true, external: false)

      expect(described_class.new.questions).to eq(total: 3, answered: 2, unanswered: 1)
    end

    it "counts questions by when they were asked" do
      question(answered: true, at: 2.months.ago)

      expect(described_class.new(from: 1.month.ago).questions[:total]).to eq(0)
    end
  end

  describe "#end_user_messages" do
    it "counts what end-users sent in the period, not replies or editors' messages" do
      create(:message, :incoming, external_id: "a")
      create(:message, :incoming, external_id: "b", created_at: 2.months.ago)
      create(:message, :incoming, external_id: nil)
      create(:message, :outgoing, external_id: "c")

      expect(described_class.new.end_user_messages).to eq(2)
      expect(described_class.new(from: 1.month.ago).end_user_messages).to eq(1)
    end
  end

  describe "#hubs" do
    it "splits the hubs created in the period by whether they still exist" do
      create(:hub, created_at: 2.months.ago)
      create(:hub)
      create(:hub, plan: :free).destroy!

      expect(described_class.new.hubs).to eq(created: 3, active: 2, deleted: 1)
      expect(described_class.new(from: 1.month.ago).hubs).to eq(created: 2, active: 1, deleted: 1)
    end
  end

  describe "#organizations" do
    it "counts organizations created in the period and those with a hub that still exists" do
      create(:hub)
      Organization.create!(name: "Left behind")

      expect(described_class.new.organizations).to eq(created: 2, active: 1)
    end
  end
end
