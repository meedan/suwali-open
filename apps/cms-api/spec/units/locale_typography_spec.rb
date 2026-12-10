require_relative "../unit_spec_helper"
require "yaml"

# The frontend lints its copy for typographic apostrophes and quotes; this holds the backend's English
# strings to the same rule. The other locale files come from Crowdin, so only English is checked.
RSpec.describe "English locale strings" do
  def strings(node, path = [], &block)
    case node
    when Hash then node.each { |key, value| strings(value, path + [key], &block) }
    when Array then node.each_with_index { |value, index| strings(value, path + [index], &block) }
    when String then yield path.join("."), node
    end
  end

  %w[en.yml devise.en.yml].each do |file|
    it "use typographic apostrophes and quotes in #{file}" do
      offending = []
      strings(YAML.load_file(File.expand_path("../../config/locales/#{file}", __dir__))) do |key, value|
        offending << "#{key}: #{value}" if value.match?(/['"]/)
      end

      expect(offending).to be_empty, "Use ’ and “ ” instead of ' and \" in:\n#{offending.join("\n")}"
    end
  end
end
