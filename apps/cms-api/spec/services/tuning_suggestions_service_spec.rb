require "rails_helper"

RSpec.describe TuningSuggestionsService, type: :service do
  let(:hub) { create(:hub) }
  let(:source) { create(:source, hub: hub, name: "Newsroom") }
  let(:conversation) { create(:conversation, :external, hub: hub) }

  def document(published_at, source: self.source, created_at: Time.current)
    create(:document, source: source, published_at: published_at, created_at: created_at)
  end

  def cite(document, conversation: self.conversation)
    answer = create(:message, :outgoing, conversation: conversation, answered: true)
    create(:message_data_source_item, message: answer, item: document)
  end

  it "falls back to the document-count rule and suggests no window or cut-off without enough citations" do
    document(1.day.ago)

    suggestions = described_class.new(hub).suggestions

    expect(suggestions["recency_first"]).to eq(
      "value" => false,
      "reasons" => [
        {"code" => "not_enough_citations", "data" => {"citations_count" => 0, "dated_citations_count" => 0, "answers_count" => 0, "minimum" => 20}},
        {"code" => "documents_under_threshold", "data" => {"documents_count" => 1, "threshold" => 100}}
      ]
    )
    expect(suggestions["recency_window_days"]["value"]).to be_nil
    expect(suggestions["max_content_age_days"]["value"]).to be_nil
  end

  it "suggests the window and cut-off that cover recent citations, explaining the old content" do
    stub_const("#{described_class}::MINIMUM_CITATIONS", 5)
    recent = document(10.days.ago)
    older = document(60.days.ago)
    import = create(:source, hub: hub, name: "Old website import")
    3.times { document(3.years.ago, source: import, created_at: Time.zone.parse("2026-09-03 10:00")) }
    undated = document(nil)
    2.times { cite(recent) }
    2.times { cite(older) }
    # recency-first never searches undated documents first, so the window counts this one as outside it
    cite(undated)
    # neither the hub team testing internally nor another hub's answers count
    cite(document(5.years.ago), conversation: create(:conversation, hub: hub))
    cite(create(:document, published_at: 5.years.ago), conversation: create(:conversation, :external))

    suggestions = described_class.new(hub).suggestions

    expect(suggestions["answers_count"]).to eq(5)
    expect(suggestions["recency_first"]["value"]).to be(true)
    expect(suggestions["recency_window_days"]).to eq(
      "value" => 90,
      "reasons" => [
        {"code" => "cited_documents_within_window", "data" => {"citations_count" => 5, "dated_citations_count" => 4, "answers_count" => 5, "window_days" => 90, "percent" => 80}},
        {"code" => "documents_without_date", "data" => {"count" => 1, "percent" => 14}}
      ]
    )
    expect(suggestions["max_content_age_days"]["value"]).to eq(365)
    expect(suggestions["max_content_age_days"]["reasons"].drop(1)).to eq([
      {"code" => "documents_older_than_age", "data" => {"max_age_days" => 365, "count" => 4, "percent" => 57}},
      {"code" => "documents_imported_together", "data" => {"source_name" => "Old website import", "documents_count" => 3, "imported_on" => "2026-09-03"}}
    ])
    expect(suggestions["documents_by_month"]).to include(
      {"month" => 10.days.ago.strftime("%Y-%m"), "published" => 1, "cited" => 2}
    )
    expect(suggestions["undated_documents_count"]).to eq(1)
  end

  it "never suggests a cut-off shorter than the hub's stored window, which saving it would reject" do
    stub_const("#{described_class}::MINIMUM_CITATIONS", 1)
    hub.update!(tuning: {"recency_window_days" => 400})
    cite(document(10.days.ago))
    document(3.years.ago)

    expect(described_class.new(hub).suggestions["max_content_age_days"]["value"]).to eq(730)
  end

  it "suggests no window when every dated document is newer than the shortest one" do
    stub_const("#{described_class}::MINIMUM_CITATIONS", 1)
    cite(document(10.days.ago))

    suggestions = described_class.new(hub).suggestions

    expect(suggestions["recency_first"]["value"]).to be(false)
    expect(suggestions["recency_window_days"]).to eq(
      "value" => nil,
      "reasons" => [{"code" => "content_newer_than_windows", "data" => {"oldest_published_on" => 10.days.ago.to_date.iso8601, "shortest_window_days" => 30}}]
    )
  end

  it "suggests short answers when SMS is connected" do
    hub.update!(custom_limits: {"sms" => true})
    create(:sms_messaging_integration, hub: hub, active: true)

    expect(described_class.new(hub).suggestions["answer_length"]).to eq(
      "value" => "short",
      "reasons" => [{"code" => "sms_connected"}]
    )
  end

  it "suggests no answer length when SMS is not connected" do
    hub.update!(custom_limits: {"sms" => true})
    create(:whatsapp_messaging_integration, hub: hub, active: true)
    create(:sms_messaging_integration, hub: hub, active: false)

    expect(described_class.new(hub).suggestions["answer_length"]).to eq(
      "value" => nil,
      "reasons" => [{"code" => "sms_not_connected"}]
    )
  end
end
