# Suggested tuning for hub admins, from recent answers' citations and the hub's messaging integrations; never applied
# on its own. Reasons are codes plus data that the frontend translates.
class TuningSuggestionsService
  PERIOD_DAYS = 30
  MINIMUM_CITATIONS = 20
  RECENCY_FIRST_DOCUMENTS_THRESHOLD = 100
  WINDOW_OPTIONS_DAYS = [30, 90, 180, 365].freeze
  WINDOW_COVERAGE_PERCENT = 80
  MAX_AGE_OPTIONS_DAYS = [365, 730, 1095, 1825].freeze
  MAX_AGE_COVERAGE_PERCENT = 95
  # a cut-off that ignores less than this share of the documents changes nothing in practice
  MAX_AGE_MINIMUM_IGNORED_PERCENT = 5

  def initialize(hub)
    @hub = hub
  end

  def suggestions
    window_days = suggested_window_days
    {
      "checked_at" => Time.current.iso8601,
      "period_days" => PERIOD_DAYS,
      "answers_count" => answers_count,
      "thresholds" => {
        "minimum_citations" => MINIMUM_CITATIONS,
        "recency_first_documents" => RECENCY_FIRST_DOCUMENTS_THRESHOLD,
        "window_coverage_percent" => WINDOW_COVERAGE_PERCENT,
        "max_age_coverage_percent" => MAX_AGE_COVERAGE_PERCENT,
        "max_age_minimum_ignored_percent" => MAX_AGE_MINIMUM_IGNORED_PERCENT
      },
      "recency_first" => recency_first_suggestion(window_days),
      "recency_window_days" => window_suggestion(window_days),
      "max_content_age_days" => max_age_suggestion(window_days),
      "answer_length" => answer_length_suggestion,
      "documents_by_month" => documents_by_month,
      "undated_documents_count" => undated_documents_count
    }
  end

  private

  def documents
    Document.joins(:source).merge(@hub.sources.not_deleted).where(active: true)
  end

  def dated_documents
    documents.where.not(published_at: nil)
  end

  def documents_count
    @documents_count ||= documents.count
  end

  def undated_documents_count
    @undated_documents_count ||= documents.where(published_at: nil).count
  end

  def answers
    Message.where(conversation: @hub.conversations.not_deleted.not_internal)
      .where(direction: "outgoing", answered: true, created_at: PERIOD_DAYS.days.ago..)
  end

  def answers_count
    @answers_count ||= answers.count
  end

  # One publication date (nil when undated) per document cited in an answer, so a document cited twice counts twice
  def cited_published_at
    @cited_published_at ||= documents
      .joins("INNER JOIN message_data_source_items ON message_data_source_items.item_type = 'Document' " \
             "AND message_data_source_items.item_id = documents.id")
      .where(message_data_source_items: {message_id: answers.select(:id)})
      .pluck(:published_at)
  end

  def enough_citations?
    cited_published_at.size >= MINIMUM_CITATIONS
  end

  def cited_dated_published_at
    @cited_dated_published_at ||= cited_published_at.compact
  end

  # The window weighs undated citations as outside it, since recency-first never searches them first; the cut-off
  # never removes them, so it weighs dated citations only
  def coverage_percent(days, published_at = cited_published_at)
    since = days.days.ago
    (published_at.count { |date| date && date >= since } * 100.0 / published_at.size).round
  end

  # A window that keeps every dated document prefers nothing
  def window_options
    @window_options ||= WINDOW_OPTIONS_DAYS.select { |days| oldest_published_at && days.days.ago > oldest_published_at }
  end

  def oldest_published_at
    @oldest_published_at ||= dated_documents.minimum(:published_at)
  end

  def suggested_window_days
    return unless enough_citations?

    window_options.find { |days| coverage_percent(days) >= WINDOW_COVERAGE_PERCENT }
  end

  def recency_first_suggestion(window_days)
    return {"value" => !window_days.nil?, "reasons" => [window_reason(window_days)]} if enough_citations?

    over_threshold = documents_count > RECENCY_FIRST_DOCUMENTS_THRESHOLD
    {
      "value" => over_threshold,
      "reasons" => [
        not_enough_citations_reason,
        {
          "code" => over_threshold ? "documents_over_threshold" : "documents_under_threshold",
          "data" => {"documents_count" => documents_count, "threshold" => RECENCY_FIRST_DOCUMENTS_THRESHOLD}
        }
      ]
    }
  end

  def window_suggestion(window_days)
    reasons = [enough_citations? ? window_reason(window_days) : not_enough_citations_reason]
    if undated_documents_count.positive?
      reasons << {
        "code" => "documents_without_date",
        "data" => {"count" => undated_documents_count, "percent" => (undated_documents_count * 100.0 / documents_count).round}
      }
    end
    {"value" => window_days, "reasons" => reasons}
  end

  def window_reason(window_days)
    if window_options.empty?
      return {
        "code" => "content_newer_than_windows",
        "data" => {"oldest_published_on" => oldest_published_at&.to_date&.iso8601, "shortest_window_days" => WINDOW_OPTIONS_DAYS.first}
      }
    end

    days = window_days || window_options.last
    {"code" => "cited_documents_within_window", "data" => citation_data.merge("window_days" => days, "percent" => coverage_percent(days))}
  end

  def max_age_suggestion(window_days)
    return {"value" => nil, "reasons" => [not_enough_citations_reason]} unless enough_citations?
    return {"value" => nil, "reasons" => [{"code" => "no_dated_citations", "data" => citation_data}]} if cited_dated_published_at.empty?

    # never below the stored window either, or saving only the cut-off would fail Hub#tuning_schema
    minimum_days = [window_days.to_i, @hub.tuning.to_h.with_indifferent_access[:recency_window_days].to_i].max
    options = MAX_AGE_OPTIONS_DAYS.select { |days| days >= minimum_days }
    return {"value" => nil, "reasons" => [{"code" => "window_longer_than_ages", "data" => {"window_days" => minimum_days}}]} if options.empty?

    max_age_days = options.find { |days| coverage_percent(days, cited_dated_published_at) >= MAX_AGE_COVERAGE_PERCENT }
    days = max_age_days || options.last
    percent = coverage_percent(days, cited_dated_published_at)
    reasons = [{"code" => "cited_documents_within_age", "data" => citation_data.merge("max_age_days" => days, "percent" => percent)}]
    return {"value" => nil, "reasons" => reasons} unless max_age_days

    older = dated_documents.where(published_at: ...max_age_days.days.ago)
    older_count = older.count
    older_percent = older_count * 100.0 / documents_count
    reasons << {
      "code" => "documents_older_than_age",
      "data" => {"max_age_days" => max_age_days, "count" => older_count, "percent" => older_percent.round}
    }
    return {"value" => nil, "reasons" => reasons} if older_percent < MAX_AGE_MINIMUM_IGNORED_PERCENT

    imported_together = imported_together_reason(older, older_count)
    reasons << imported_together if imported_together
    {"value" => max_age_days, "reasons" => reasons}
  end

  # Most of the old content arriving on one day from one source, e.g. a website's backlog on its first crawl
  def imported_together_reason(older, older_count)
    (source_id, imported_on), count = older.group("documents.source_id", Arel.sql("DATE(documents.created_at)"))
      .order(Arel.sql("COUNT(*) DESC")).limit(1).count.first
    return if count * 2 < older_count

    {
      "code" => "documents_imported_together",
      "data" => {"source_name" => @hub.sources.find(source_id).name, "documents_count" => count, "imported_on" => imported_on.iso8601}
    }
  end

  def answer_length_suggestion
    sms_connected = @hub.messaging_integrations.exists?(type: SmsMessagingIntegration.name, active: true)
    {
      "value" => sms_connected ? "short" : nil,
      "reasons" => [{"code" => sms_connected ? "sms_connected" : "sms_not_connected"}]
    }
  end

  def not_enough_citations_reason
    {"code" => "not_enough_citations", "data" => citation_data.merge("minimum" => MINIMUM_CITATIONS)}
  end

  def citation_data
    {"citations_count" => cited_published_at.size, "dated_citations_count" => cited_dated_published_at.size, "answers_count" => answers_count}
  end

  def documents_by_month
    published = dated_documents.group(Arel.sql("DATE_TRUNC('month', documents.published_at)")).count
      .transform_keys { |month| month.strftime("%Y-%m") }
    cited = cited_dated_published_at.map { |published_at| published_at.strftime("%Y-%m") }.tally
    published.keys.sort.map { |month| {"month" => month, "published" => published[month], "cited" => cited.fetch(month, 0)} }
  end
end
