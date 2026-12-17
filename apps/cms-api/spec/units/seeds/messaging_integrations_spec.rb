require_relative "../../unit_spec_helper"
require "yaml"

# The WhatsApp webhook finds a hub by comparing phone_number_id with the string in Meta's payload, and Signal by
# phone_number, so an unquoted id never matches, and two hubs sharing one send every message to the same hub.
# Telegram's bot_id stays an integer, as getMe returns it.
id_keys = %w[pin waba_id business_id phone_number phone_number_id bot_token bot_username].freeze

RSpec.describe "Seeded messaging integrations" do
  credentials_by_hub = Dir[File.expand_path("../../../db/seeds/data/*/messaging_integrations.yml", __dir__)].to_h do |path|
    [File.basename(File.dirname(path)), YAML.load_file(path).map { |attrs| [attrs["type"], attrs["credentials"].to_h] }]
  end

  credentials_by_hub.each do |hub, integrations|
    integrations.each do |type, credentials|
      it "quotes every id in #{hub}'s #{type}" do
        non_strings = credentials.slice(*id_keys).reject { |_key, value| value.is_a?(String) }
        expect(non_strings).to be_empty
      end
    end
  end

  it "gives each hub its own ids" do
    integrations = credentials_by_hub.values.flatten(1)
    integrations.group_by(&:first).each_value do |same_type|
      (id_keys - ["pin"]).each do |key|
        values = same_type.filter_map { |_type, credentials| credentials[key] }
        expect(values).to eq(values.uniq), "#{key} is shared between hubs"
      end
    end
  end
end
