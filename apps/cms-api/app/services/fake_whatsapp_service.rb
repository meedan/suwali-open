# Answers a seeded WhatsappMessagingIntegration's status reads in development, so its fake credentials show a
# status instead of being sent to Meta. A seeded integration picks a scenario with its fake_status credential.
class FakeWhatsappService
  SCENARIOS = {
    "healthy" => {
      phone_number_status: {quality_rating: "GREEN", status: "CONNECTED", account_mode: "LIVE", name_status: "APPROVED"},
      business_verification_status: "VERIFIED",
      templates: Hub::TONES.to_h { |tone| [tone, {"status" => "APPROVED", "category" => "UTILITY"}] }
    },
    # Connected but stuck in setup: the display name and the default tone's template were rejected, business
    # verification and the other templates are still in review, and Meta moved one template to marketing
    "setup_problems" => {
      phone_number_status: {quality_rating: "GREEN", status: "CONNECTED", account_mode: "LIVE", name_status: "DECLINED"},
      business_verification_status: "PENDING",
      templates: {
        "journalist" => {"status" => "REJECTED", "category" => "UTILITY"},
        "advocate" => {"status" => "PENDING", "category" => "UTILITY"},
        "executive" => {"status" => "PENDING", "category" => "MARKETING"}
      }
    }
  }.freeze

  def initialize(scenario = nil)
    @scenario = SCENARIOS.fetch(scenario.presence || "healthy")
  end

  def fetch_phone_number_status(_phone_number_id, _business_token)
    @scenario[:phone_number_status]
  end

  def fetch_business_verification_status(_waba_id, _business_token)
    @scenario[:business_verification_status]
  end

  def fetch_message_templates(_waba_id, _business_token, _name = nil)
    SUPPORTED_LANGUAGES.keys.product(Hub::TONES).map do |language, tone|
      {
        "name" => WhatsappMessagingIntegration.topic_notification_template_name(tone),
        "language" => WhatsappMessagingIntegration.template_language_code(language)
      }.merge(@scenario[:templates].fetch(tone))
    end
  end
end
