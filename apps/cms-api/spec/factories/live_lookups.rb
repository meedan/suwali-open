FactoryBot.define do
  factory :live_lookup do
    description { "Finds where the user votes, given their voter ID number." }
    hub { build(:hub) }
    inputs { [{"name" => "voter_id", "description" => "The voter ID number", "format" => "[A-Z]{3}[0-9]{7}", "ask" => "What is your voter ID number?"}] }
    sequence(:name) { |n| "polling_station_#{n}" }
    request { {"url" => "https://api.example.com/v1/polling-station", "params" => {"id" => "{voter_id}"}, "headers" => {"Authorization" => "Bearer {secret:api_key}"}} }
    response { {"data_path" => "data", "passage" => "Polling station: {buildingName}."} }
    secrets { {"api_key" => "key"} }
    source_label { "Example API" }
  end
end
