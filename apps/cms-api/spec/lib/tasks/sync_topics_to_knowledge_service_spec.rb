require "rails_helper"
require "rake"

RSpec.describe "topics:sync_to_knowledge_service" do
  before(:all) do
    Rails.application.load_tasks unless Rake::Task.task_defined?("topics:sync_to_knowledge_service")
  end

  after do
    Rake::Task["topics:sync_to_knowledge_service"].reenable
    ENV.delete("apply")
    ENV.delete("interval")
  end

  def invoke_task
    KnowledgeServiceWorker.jobs.clear
    Rake::Task["topics:sync_to_knowledge_service"].invoke
  end

  def run_task(apply: true)
    ENV["apply"] = "true" if apply
    expect { invoke_task }.to output.to_stdout
  end

  def synced_with_topic(item)
    item.update_columns(sync_status: :complete)
    item.topic_items.create!(topic: create(:topic, hub: item.hub))
    item
  end

  it "enqueues nothing without apply=true" do
    synced_with_topic(create(:document))

    run_task(apply: false)

    expect(sync_topics_jobs).to be_empty
  end

  it "enqueues a topics sync for each synced item with topics" do
    document = synced_with_topic(create(:document))
    notebook = synced_with_topic(create(:notebook, published: true))
    contribution = synced_with_topic(create(:contribution))

    run_task

    expect(sync_topics_jobs.map { |job| job["args"].last }).to contain_exactly(
      "Document/#{document.id}", "Notebook/#{notebook.id}", "Contribution/#{contribution.id}"
    )
  end

  context "with time frozen" do
    around { |example| freeze_time { example.run } }

    def delays
      sync_topics_jobs.map { |job| (job["at"] - Time.current.to_f).round(3) }
    end

    it "spaces the syncs half a second apart across every type of item" do
      synced_with_topic(create(:document))
      synced_with_topic(create(:notebook, published: true))
      synced_with_topic(create(:contribution))

      run_task

      expect(delays).to eq([0.5, 1.0, 1.5])
    end

    it "spaces the syncs by the given interval" do
      synced_with_topic(create(:document))
      synced_with_topic(create(:contribution))
      ENV["interval"] = "2"

      run_task

      expect(delays).to eq([2.0, 4.0])
    end
  end

  it "refuses an interval that is not positive" do
    synced_with_topic(create(:document))
    ENV["apply"] = "true"
    ENV["interval"] = "0"

    expect { invoke_task }.to raise_error(SystemExit).and output(/interval/).to_stderr
    expect(sync_topics_jobs).to be_empty
  end

  it "refuses an interval that is not a number" do
    synced_with_topic(create(:document))
    ENV["apply"] = "true"
    ENV["interval"] = "0.5s"

    expect { invoke_task }.to raise_error(ArgumentError)
    expect(sync_topics_jobs).to be_empty
  end

  it "skips items without topics" do
    create(:document).update_columns(sync_status: :complete)

    run_task

    expect(sync_topics_jobs).to be_empty
  end

  it "skips items that are not synced" do
    synced_with_topic(create(:document)).update_columns(sync_status: :pending)
    synced_with_topic(create(:document)).update_columns(sync_status: :error)

    run_task

    expect(sync_topics_jobs).to be_empty
  end

  it "skips inactive items" do
    synced_with_topic(create(:contribution)).update_columns(active: false)

    run_task

    expect(sync_topics_jobs).to be_empty
  end

  it "skips unpublished notebooks" do
    synced_with_topic(create(:notebook, published: false))

    run_task

    expect(sync_topics_jobs).to be_empty
  end
end
