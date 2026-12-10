require "rails_helper"

RSpec.describe HubMilestonesService, type: :service do
  describe "#milestones" do
    let(:hub) { create(:hub, plan: :free) }

    def insert_source(hub, preloaded:, created_at:)
      # insert_all! skips Source's Knowledge Service callbacks, which this test doesn't need.
      Source.insert_all!(
        [{hub_id: hub.id, name: "Docs", source_type: 5, config: {}, active: true, preloaded: preloaded,
          documents_count: 0, created_at: created_at, updated_at: created_at}],
        returning: %w[id]
      ).pluck("id").first
    end

    it "leaves every milestone nil for a hub that has reached none" do
      expect(described_class.new(hub.id).milestones).to eq(
        source_added_at: nil, second_editor_joined_at: nil, messaging_connected_at: nil, converted_to_paid_at: nil
      )
    end

    it "uses the earliest non-preloaded source, even one since removed" do
      insert_source(hub, preloaded: true, created_at: Time.utc(2026, 1, 1))
      first = insert_source(hub, preloaded: false, created_at: Time.utc(2026, 2, 1))
      insert_source(hub, preloaded: false, created_at: Time.utc(2026, 3, 1))
      ActiveRecord::Base.connection.execute(ActiveRecord::Base.sanitize_sql(["DELETE FROM sources WHERE id = ?", first]))

      expect(described_class.new(hub.id).milestones[:source_added_at]).to eq("2026-02-01T00:00:00Z")
    end

    it "counts the second membership, not the creator's own" do
      travel_to(Time.utc(2026, 1, 1)) { create(:hub_membership, hub: hub) }
      expect(described_class.new(hub.id).milestones[:second_editor_joined_at]).to be_nil

      travel_to(Time.utc(2026, 1, 5)) { create(:hub_membership, hub: hub) }
      travel_to(Time.utc(2026, 1, 9)) { create(:hub_membership, hub: hub) }
      expect(described_class.new(hub.id).milestones[:second_editor_joined_at]).to eq("2026-01-05T00:00:00Z")
    end

    it "records the first conversion from a free plan to a paid one" do
      travel_to(Time.utc(2026, 4, 1)) { hub.update!(plan: :free_unrestricted) }
      expect(described_class.new(hub.id).milestones[:converted_to_paid_at]).to be_nil

      travel_to(Time.utc(2026, 5, 1)) { hub.update!(plan: :standard, trial_started_at: nil, trial_ends_at: nil) }
      expect(described_class.new(hub.id).milestones[:converted_to_paid_at]).to eq("2026-05-01T00:00:00Z")
    end

    it "agrees with the activity timeline it replaces on the hub page" do
      travel_to(Time.utc(2026, 1, 1)) { create(:hub_membership, hub: hub) }
      travel_to(Time.utc(2026, 1, 5)) { create(:hub_membership, hub: hub) }
      insert_source(hub, preloaded: false, created_at: Time.utc(2026, 2, 1))

      timeline = HubActivityService.new(hub.id).timeline
      earliest = ->(type) { timeline.select { |e| e["type"] == type }.map { |e| Time.zone.parse(e["at"].to_s) }.sort }
      milestones = described_class.new(hub.id).milestones

      expect(Time.zone.parse(milestones[:source_added_at])).to eq(earliest.call("source_added").first)
      expect(Time.zone.parse(milestones[:second_editor_joined_at])).to eq(earliest.call("membership_added").second)
    end
  end
end
