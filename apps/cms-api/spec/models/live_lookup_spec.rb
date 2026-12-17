require "rails_helper"

RSpec.describe LiveLookup, type: :model do
  it "is valid with valid attributes" do
    expect(build(:live_lookup)).to be_valid
  end

  it "keeps the json with string keys, as the Knowledge Service gets it after a reload" do
    lookup = build(:live_lookup, response: {passage: "Polling station: {buildingName}."})

    expect(lookup).to be_valid
    expect(lookup.response).to eq({"passage" => "Polling station: {buildingName}."})
  end

  it "stores the secrets encrypted" do
    lookup = create(:live_lookup)

    lookup.reload

    expect(lookup).to be_encrypted_attribute(:secrets)
    expect(lookup.secrets).to eq({"api_key" => "key"})
  end

  request_with = ->(url, headers = {"Authorization" => "Bearer {secret:api_key}"}) { {"url" => url, "headers" => headers} }
  input = ->(name) { {"name" => name, "description" => "d", "format" => "[0-9]+", "ask" => "a"} }

  {
    "a placeholder in the host" => [{request: request_with.call("https://{voter_id}.example.com/")}, :error_live_lookup_url_placeholder_host],
    "a query in the url" => [{request: request_with.call("https://api.example.com/?id={voter_id}")}, :error_live_lookup_url_query],
    "a secret in the url" => [{request: request_with.call("https://api.example.com/{secret:api_key}/{voter_id}")}, :error_live_lookup_secret_in_url],
    "a plain http url" => [{request: request_with.call("http://api.example.com/{voter_id}")}, :error_live_lookup_invalid_request],
    "an unparseable url" => [{request: request_with.call("https://api.example.com/{voter_id} x")}, :error_live_lookup_invalid_request],
    "an input missing a key" => [{inputs: [input.call("voter_id").except("ask")]}, :error_live_lookup_invalid_inputs],
    "duplicate inputs" => [{inputs: [input.call("voter_id"), input.call("voter_id")]}, :error_live_lookup_duplicate_inputs],
    "an invalid format" => [{inputs: [input.call("voter_id").merge("format" => "[")]}, :error_live_lookup_invalid_format, {name: "voter_id"}],
    "a secret in the passage" => [{response: {"passage" => "{secret:api_key}"}}, :error_live_lookup_secret_in_passage],
    "an unknown key" => [{response: {"passage" => "p", "extra" => 1}}, :error_live_lookup_invalid_response],
    "a secret that isn't text" => [{secrets: {"api_key" => 1}}, :error_live_lookup_invalid_secrets],
    "an input the request never uses" => [{inputs: [input.call("voter_id"), input.call("state")]}, :error_live_lookup_unused_inputs, {names: "state"}],
    "a secret placeholder without a secret" => [{request: request_with.call("https://api.example.com/{voter_id}", {"Authorization" => "Bearer {secret:api_key} {secret:token}"})}, :error_live_lookup_undeclared_secrets, {names: "token"}]
  }.each do |description, (attributes, error, interpolations)|
    it "is invalid with #{description}" do
      lookup = build(:live_lookup, **attributes)

      lookup.validate

      expect(lookup.errors[:base]).to eq([I18n.t(error, **interpolations.to_h)])
    end
  end

  it "is invalid with an end-user input in a header" do
    lookup = build(:live_lookup, request: request_with.call("https://api.example.com/{voter_id}", {"X" => "{voter_id} {secret:api_key}"}))

    lookup.validate

    expect(lookup.errors[:base]).to eq([I18n.t(:error_live_lookup_input_in_header, name: "X")])
  end

  it "names undeclared and unused placeholders" do
    lookup = build(:live_lookup, request: request_with.call("https://api.example.com/{voter_id}/{state}"), secrets: {"api_key" => "key", "other" => "x"})

    lookup.validate

    expect(lookup.errors[:base]).to eq([I18n.t(:error_live_lookup_undeclared_inputs, names: "state"), I18n.t(:error_live_lookup_unused_secrets, names: "other")])
  end
end
