# RAILS_ENV=production bundle exec rake backfill_hub_tuning
#
# Run right after deploying hub tuning, so hubs keep the behaviour they had: recency-first where the old document-count
# rule applied, and the ELECTION_GUARDRAILS / LOCATION_GATE feature flags. Safe to rerun: it never overwrites a value
# already in tuning.
desc "Backfills hub tuning from the recency-first suggestion and the election guardrails and location gate feature flags"
task backfill_hub_tuning: :environment do
  flags = %w[ELECTION_GUARDRAILS LOCATION_GATE]

  count = 0
  Hub.find_each do |hub|
    tuning = hub.tuning.to_h.stringify_keys
    allowed_features = hub.allowed_features.to_h
    tuning["recency_first"] = true if !tuning.key?("recency_first") && hub.total_documents > TuningSuggestionsService::RECENCY_FIRST_DOCUMENTS_THRESHOLD
    tuning["election_guardrails"] = true if !tuning.key?("election_guardrails") && allowed_features["ELECTION_GUARDRAILS"] == true
    tuning["required_context"] = ["location"] if !tuning.key?("required_context") && allowed_features["LOCATION_GATE"] == true
    allowed_features = allowed_features.except(*flags)
    next if tuning == hub.tuning && allowed_features == hub.allowed_features.to_h

    hub.update_columns(tuning: tuning, allowed_features: allowed_features)
    count += 1
  end

  message = "Backfilled tuning on #{count} hub(s)"
  puts message
  LogService.log(:info, "Rake Task: Backfill hub tuning", message)
end
