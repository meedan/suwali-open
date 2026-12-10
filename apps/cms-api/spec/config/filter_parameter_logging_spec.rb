require "rails_helper"

RSpec.describe "Parameter filtering" do
  def filtered(params)
    ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters).filter(params)
  end

  it "filters personal data from signup params" do
    params = {"user" => {"email" => "person@example.org", "unconfirmed_email" => "new@example.org", "phone_number" => "+15551234567"}}

    expect(filtered(params)["user"].values).to all(eq("[FILTERED]"))
  end

  it "filters integration credentials" do
    expect(filtered("credentials" => {"bot_token" => "abc"})["credentials"]).to eq("[FILTERED]")
  end

  it "filters sender and recipient numbers from SMS webhooks" do
    params = {"From" => "+15551234567", "To" => "+15557654321", "messaging_integration_id" => "7"}

    expect(filtered(params)).to eq("From" => "[FILTERED]", "To" => "[FILTERED]", "messaging_integration_id" => "7")
  end

  it "filters user numbers from WhatsApp webhooks" do
    value = {
      "contacts" => [{"wa_id" => "15551234567"}],
      "messages" => [{"from" => "15551234567", "type" => "text"}],
      "statuses" => [{"recipient_id" => "15551234567", "status" => "delivered"}]
    }

    filtered_value = filtered("entry" => [{"changes" => [{"value" => value}]}]).dig("entry", 0, "changes", 0, "value")

    expect(filtered_value).to eq(
      "contacts" => [{"wa_id" => "[FILTERED]"}],
      "messages" => [{"from" => "[FILTERED]", "type" => "text"}],
      "statuses" => [{"recipient_id" => "[FILTERED]", "status" => "delivered"}]
    )
  end

  it "filters WhatsApp users who hide their phone number" do
    value = {
      "contacts" => [{"user_id" => "US.13491208655302741918", "parent_user_id" => "US.ENT.11815799212886844830", "profile" => {"name" => "Ada", "username" => "ada"}}],
      "messages" => [{"from_user_id" => "US.13491208655302741918", "from_parent_user_id" => "US.ENT.11815799212886844830", "type" => "text"}],
      "statuses" => [{"recipient_user_id" => "US.13491208655302741918", "recipient_parent_user_id" => "US.ENT.11815799212886844830", "status" => "read"}]
    }

    filtered_value = filtered("entry" => [{"changes" => [{"value" => value}]}]).dig("entry", 0, "changes", 0, "value")

    expect(filtered_value).to eq(
      "contacts" => [{"user_id" => "[FILTERED]", "parent_user_id" => "[FILTERED]", "profile" => "[FILTERED]"}],
      "messages" => [{"from_user_id" => "[FILTERED]", "from_parent_user_id" => "[FILTERED]", "type" => "text"}],
      "statuses" => [{"recipient_user_id" => "[FILTERED]", "recipient_parent_user_id" => "[FILTERED]", "status" => "read"}]
    )
  end

  it "filters contact cards shared in WhatsApp messages" do
    value = {
      "contacts" => [{"wa_id" => "15551234567"}],
      "messages" => [{"type" => "contacts", "contacts" => [{"name" => {"formatted_name" => "Grace Hopper"}, "org" => {"company" => "Navy"}}]}]
    }

    filtered_value = filtered("entry" => [{"changes" => [{"value" => value}]}]).dig("entry", 0, "changes", 0, "value")

    expect(filtered_value).to eq(
      "contacts" => [{"wa_id" => "[FILTERED]"}],
      "messages" => [{"type" => "contacts", "contacts" => "[FILTERED]"}]
    )
  end

  it "filters locations shared in WhatsApp messages" do
    value = {"messages" => [{"type" => "location", "location" => {"latitude" => 38.7, "longitude" => -9.1}}]}

    filtered_value = filtered("entry" => [{"changes" => [{"value" => value}]}]).dig("entry", 0, "changes", 0, "value")

    expect(filtered_value).to eq("messages" => [{"type" => "location", "location" => "[FILTERED]"}])
  end

  it "filters locations and venues shared in Telegram messages" do
    params = {"message" => {"location" => {"latitude" => 38.7, "longitude" => -9.1}, "venue" => {"title" => "Home", "address" => "1 Main St"}}}

    expect(filtered(params)).to eq("message" => {"location" => "[FILTERED]", "venue" => "[FILTERED]"})
  end

  it "keeps location as a hub required context" do
    params = {"hub" => {"tuning" => {"required_context" => ["location"]}}}

    expect(filtered(params)).to eq(params)
  end

  it "keeps our own user ids in wrapped JSON params" do
    params = {"user_id" => "5", "hub" => {"user_id" => "5", "profile" => "admin"}}

    expect(filtered(params)).to eq(params)
  end

  it "filters the sender from Telegram webhooks" do
    params = {"message" => {"from" => {"id" => 123456789, "first_name" => "Ada"}, "text" => "hi"}}

    expect(filtered(params)).to eq("message" => {"from" => "[FILTERED]", "text" => "hi"})
  end

  it "filters the chat and forwarded sender from Telegram webhooks" do
    params = {"message" => {"chat" => {"id" => 123456789, "username" => "ada"}, "forward_from" => {"id" => 987654321}}}

    expect(filtered(params)).to eq("message" => {"chat" => "[FILTERED]", "forward_from" => "[FILTERED]"})
  end

  it "filters shared contacts and the forwarded origin from Telegram webhooks" do
    params = {
      "message" => {
        "contact" => {"first_name" => "Grace", "user_id" => 555},
        "forward_origin" => {"type" => "user", "sender_user" => {"id" => 987654321}}
      }
    }

    expect(filtered(params)).to eq("message" => {"contact" => "[FILTERED]", "forward_origin" => "[FILTERED]"})
  end

  it "keeps date range query params" do
    params = {"from" => "2026-01-01", "to" => "2026-01-31"}

    expect(filtered(params)).to eq(params)
  end

  it "keeps keys that contain from or to inside a longer name" do
    params = {"topic_id" => "3", "total" => "10", "from_date" => "2026-01-01"}

    expect(filtered(params)).to eq(params)
  end
end
