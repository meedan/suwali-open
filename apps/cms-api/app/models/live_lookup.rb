# A GET request to an external API that the Knowledge Service makes at question time, with values the end-user gives.
# Mirrors the Knowledge Service's LiveLookupConfig (apps/knowledge/app/models/live_lookup.py), which checks it again.
class LiveLookup < ApplicationRecord
  NAME_FORMAT = /\A[a-z][a-z0-9_]*\z/
  # {voter_id} is an end-user input; {secret:api_key} is filled from secrets, never from the end-user
  PLACEHOLDER = /\{(secret:)?([A-Za-z_][A-Za-z0-9_]*)\}/
  REQUEST_KEYS = %w[url params headers].freeze
  INPUT_KEYS = %w[name description format ask].freeze
  RESPONSE_KEYS = %w[data_path passage not_found].freeze

  belongs_to :hub

  encrypts :secrets
  # string keys, as they are read back from the database
  normalizes :request, :inputs, :response, :secrets, with: ->(value) { JSON.parse(value.to_json) }

  scope :enabled, -> { where(enabled: true) }

  validates :name, presence: true, format: {with: NAME_FORMAT}, uniqueness: {scope: :hub_id}
  validates :description, :source_label, presence: true
  validate :request_is_valid, :inputs_are_valid, :response_is_valid, :secrets_are_valid
  validate :placeholders_are_declared, if: -> { errors.empty? }

  def for_knowledge_service
    {
      name: name,
      description: description,
      source_label: source_label,
      secrets: secrets.to_h,
      request: request,
      inputs: inputs,
      response: response
    }
  end

  private

  def request_is_valid
    url = request.is_a?(Hash) ? request["url"] : nil
    unless url.is_a?(String) && url.start_with?("https://") && (request.keys - REQUEST_KEYS).empty? &&
        string_hash?(request.fetch("params", {})) && string_hash?(request.fetch("headers", {}))
      return errors.add(:base, I18n.t(:error_live_lookup_invalid_request))
    end

    uri = URI.parse(url.gsub(PLACEHOLDER, "x"))
    # an end-user value in the host would let them pick which server we call
    errors.add(:base, I18n.t(:error_live_lookup_url_placeholder_host)) if url.split("/")[2].to_s.include?("{")
    errors.add(:base, I18n.t(:error_live_lookup_url_query)) if uri.query.present?
    errors.add(:base, I18n.t(:error_live_lookup_secret_in_url)) if placeholders(url)[1].any?
    request.fetch("headers", {}).each do |header, value|
      errors.add(:base, I18n.t(:error_live_lookup_input_in_header, name: header)) if placeholders(value)[0].any?
    end
  rescue URI::InvalidURIError
    errors.add(:base, I18n.t(:error_live_lookup_invalid_request))
  end

  def inputs_are_valid
    valid = inputs.is_a?(Array) && inputs.all? do |input|
      input.is_a?(Hash) && input.keys.sort == INPUT_KEYS.sort && input.values.all? { |v| v.is_a?(String) && v.present? } &&
        NAME_FORMAT.match?(input["name"])
    end
    return errors.add(:base, I18n.t(:error_live_lookup_invalid_inputs)) unless valid

    names = inputs.map { |input| input["name"] }
    errors.add(:base, I18n.t(:error_live_lookup_duplicate_inputs)) if names.uniq.size != names.size
    # Ruby and Python regex syntax differ slightly, so the Knowledge Service drops a lookup whose format Python rejects
    inputs.each do |input|
      Regexp.new(input["format"])
    rescue RegexpError
      errors.add(:base, I18n.t(:error_live_lookup_invalid_format, name: input["name"]))
    end
  end

  def response_is_valid
    valid = response.is_a?(Hash) && (response.keys - RESPONSE_KEYS).empty? &&
      response["passage"].is_a?(String) && response["passage"].present? &&
      response.fetch("data_path", "").is_a?(String) &&
      response.fetch("not_found", []).is_a?(Array) && response.fetch("not_found", []).all?(Integer)
    return errors.add(:base, I18n.t(:error_live_lookup_invalid_response)) unless valid

    errors.add(:base, I18n.t(:error_live_lookup_secret_in_passage)) if placeholders(response["passage"])[1].any?
  end

  def secrets_are_valid
    errors.add(:base, I18n.t(:error_live_lookup_invalid_secrets)) unless secrets.nil? || string_hash?(secrets)
  end

  def placeholders_are_declared
    templates = [request["url"], *request.fetch("params", {}).values]
    used_inputs = templates.flat_map { |template| placeholders(template)[0] }.uniq
    used_secrets = [*request.fetch("params", {}).values, *request.fetch("headers", {}).values]
      .flat_map { |template| placeholders(template)[1] }.uniq
    declared_inputs = inputs.map { |input| input["name"] }
    declared_secrets = secrets.to_h.keys

    add_names_error(:error_live_lookup_undeclared_inputs, used_inputs - declared_inputs)
    add_names_error(:error_live_lookup_unused_inputs, declared_inputs - used_inputs)
    add_names_error(:error_live_lookup_undeclared_secrets, used_secrets - declared_secrets)
    add_names_error(:error_live_lookup_unused_secrets, declared_secrets - used_secrets)
  end

  def add_names_error(key, names)
    errors.add(:base, I18n.t(key, names: names.sort.join(", "))) if names.any?
  end

  # [input names, secret names]
  def placeholders(template)
    matches = template.scan(PLACEHOLDER)
    [matches.reject(&:first).map(&:last), matches.select(&:first).map(&:last)]
  end

  def string_hash?(value)
    value.is_a?(Hash) && value.all? { |k, v| k.is_a?(String) && v.is_a?(String) }
  end
end
