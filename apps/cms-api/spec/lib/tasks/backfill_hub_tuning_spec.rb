require "rails_helper"
require "rake"

RSpec.describe "backfill_hub_tuning" do
  before(:all) do
    Rails.application.load_tasks unless Rake::Task.task_defined?("backfill_hub_tuning")
  end

  after do
    Rake::Task["backfill_hub_tuning"].reenable
  end

  def run_task
    Rake::Task["backfill_hub_tuning"].invoke
  end

  def stub_documents_counts(counts)
    allow_any_instance_of(Hub).to receive(:total_documents) { |hub| counts.fetch(hub.id, 0) }
  end

  it "turns recency first on only for hubs the document-count rule suggests it for" do
    large = create(:hub)
    small = create(:hub)
    stub_documents_counts(large.id => 101, small.id => 100)

    run_task

    expect(large.reload.tuning).to eq({"recency_first" => true})
    expect(small.reload.tuning).to eq({})
  end

  it "moves the election guardrails and location gate feature flags into tuning" do
    hub = create(:hub, allowed_features: {"ELECTION_GUARDRAILS" => true, "LOCATION_GATE" => true, "OTHER" => true})
    off = create(:hub, allowed_features: {"LOCATION_GATE" => false})
    stub_documents_counts({})

    run_task

    expect(hub.reload.tuning).to eq({"election_guardrails" => true, "required_context" => ["location"]})
    expect(hub.allowed_features).to eq({"OTHER" => true})
    expect(off.reload.tuning).to eq({})
    expect(off.allowed_features).to eq({})
  end

  it "does not overwrite a value already set" do
    hub = create(:hub, tuning: {"recency_first" => false, "required_context" => []}, allowed_features: {"LOCATION_GATE" => true})
    stub_documents_counts(hub.id => 500)

    run_task

    expect(hub.reload.tuning).to eq({"recency_first" => false, "required_context" => []})
    expect(hub.allowed_features).to eq({})
  end

  it "changes nothing when run again" do
    hub = create(:hub, allowed_features: {"ELECTION_GUARDRAILS" => true})
    stub_documents_counts(hub.id => 101)
    run_task
    Rake::Task["backfill_hub_tuning"].reenable

    expect { run_task }.to output("Backfilled tuning on 0 hub(s)\n").to_stdout
    expect(hub.reload.tuning).to eq({"recency_first" => true, "election_guardrails" => true})
  end
end
