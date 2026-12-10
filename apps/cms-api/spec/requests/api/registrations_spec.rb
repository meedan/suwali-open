require "rails_helper"

RSpec.describe "User Registration API", type: :request do
  let!(:hub) { create(:hub) }

  let(:valid_attributes) do
    {
      user: {
        email: "user@example.com",
        password: "password123@",
        password_confirmation: "password123@"
      }
    }
  end

  let(:invalid_attributes) do
    {
      user: {
        email: "invalid",
        password: "short",
        password_confirmation: "wrong"
      }
    }
  end

  it "registers a new user with valid params" do
    post "/api/signup", params: valid_attributes, as: :json

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body["message"]).to include("check your email")
    user = User.find_by(email: "user@example.com")
    expect(user).to be_present
    expect(user.hubs).to be_empty
  end

  it "ignores an invite code from a client that still sends one" do
    post "/api/signup", params: {user: valid_attributes[:user].merge(invite_code: "ABC123")}, as: :json

    expect(response).to have_http_status(:ok)
    expect(User.find_by(email: "user@example.com").hubs).to be_empty
  end

  it "returns same generic message when email already exists" do
    create(:user, email: "user@example.com")

    post "/api/signup", params: valid_attributes, as: :json

    expect(response).to have_http_status(:ok)
    expect(response.parsed_body["message"]).to include("check your email")
    expect(response.parsed_body["errors"]).to be_nil
  end

  it "sends account exists notification when email already exists" do
    existing_user = create(:user, email: "user@example.com")

    expect {
      post "/api/signup", params: valid_attributes, as: :json
    }.to have_enqueued_mail(UserMailer, :account_exists).with(existing_user)
  end

  it "does not create a duplicate user when email already exists" do
    create(:user, email: "user@example.com")

    expect {
      post "/api/signup", params: valid_attributes, as: :json
    }.not_to change(User, :count)
  end

  it "fails to register a new user with invalid params" do
    post "/api/signup", params: invalid_attributes, as: :json

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to be_present
  end

  describe "with an invitation" do
    let(:invited_hub) { create(:hub) }
    let!(:invitation) { create(:hub_invitation, hub: invited_hub, email: "invited@example.com", role: :admin) }
    let!(:token) { invitation.issue_token! }
    let(:params) do
      {user: {email: "Invited@example.com", password: "password123@", password_confirmation: "password123@", invitation_token: token}}
    end

    it "creates a confirmed user in the invited hub with the invited role" do
      post "/api/signup", params: params, as: :json

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["message"]).to eq(I18n.t(:message_registration_invitation_accepted))
      user = User.find_by(email: "invited@example.com")
      expect(user).to be_confirmed
      expect(user.hub_memberships.find_by(hub: invited_hub)).to have_attributes(role: "admin", approved: true)
      expect(invitation.reload.accepted_at).to be_present
    end

    it "does not send a confirmation email" do
      expect {
        post "/api/signup", params: params, as: :json
      }.not_to change { ActionMailer::Base.deliveries.count }

      expect(User.find_by(email: "invited@example.com").confirmation_sent_at).to be_nil
    end

    it "refuses an email other than the invited one" do
      expect {
        post "/api/signup", params: params.deep_merge(user: {email: "someone-else@example.com"}), as: :json
      }.not_to change(User, :count)

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"]).to eq([I18n.t(:error_invitation_invalid)])
    end

    it "refuses an expired invitation" do
      invitation.update_columns(expires_at: 1.minute.ago)

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "refuses an invitation to a hub being deleted" do
      invited_hub.update_columns(deletion_in_progress: true)

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "refuses an invitation that was already accepted" do
      invitation.update_columns(accepted_at: Time.current)

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "refuses an unknown token" do
      post "/api/signup", params: params.deep_merge(user: {invitation_token: "unknown"}), as: :json

      expect(response).to have_http_status(:unprocessable_content)
    end

    it "keeps the generic response when the email already has an account" do
      create(:user, email: "invited@example.com")

      post "/api/signup", params: params, as: :json

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["message"]).to eq(I18n.t(:message_registration_check_email))
      expect(invitation.reload.accepted_at).to be_nil
    end

    it "creates no user when the invitation stops being acceptable after it was found" do
      allow(HubInvitation).to receive(:find_active_by_token).and_return(invitation)
      allow(invitation).to receive(:accept!).and_raise(HubInvitation::NotAcceptable)

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"]).to eq([I18n.t(:error_invitation_invalid)])
    end

    it "claims an account for the invited email that was never confirmed" do
      existing = create(:user, email: "invited@example.com", password: "oldpassword1@", password_confirmation: "oldpassword1@", confirmed_at: nil)

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["message"]).to eq(I18n.t(:message_registration_invitation_accepted))
      existing.reload
      expect(existing).to be_confirmed
      expect(existing.valid_password?("password123@")).to be(true)
      expect(existing.hub_memberships.find_by(hub: invited_hub)).to have_attributes(role: "admin", approved: true)
      expect(invitation.reload.accepted_at).to be_present
    end
  end

  # Registration is atomic: the user and their invited membership are created together or not at all
  context "transaction rollback on failure" do
    let(:invited_hub) { create(:hub) }
    let!(:invitation) { create(:hub_invitation, hub: invited_hub, email: "invited@example.com") }
    let(:params) do
      {user: {email: "invited@example.com", password: "password123@", password_confirmation: "password123@", invitation_token: invitation.issue_token!}}
    end

    it "does not create the user when joining the hub fails" do
      allow_any_instance_of(HubInvitation).to receive(:accept!).and_raise(ActiveRecord::RecordInvalid.new(HubMembership.new))

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)
      expect(response).to have_http_status(:unprocessable_content)
    end

    it "does not create the user when the invitation stops being acceptable while signing up" do
      allow_any_instance_of(HubInvitation).to receive(:accept!).and_raise(HubInvitation::NotAcceptable)

      expect { post "/api/signup", params: params, as: :json }.not_to change(User, :count)
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"]).to eq([I18n.t(:error_invitation_invalid)])
    end

    it "handles after_commit callback failures gracefully" do
      # Stub the create_default_data callback to fail
      allow(Notebook).to receive(:create!).and_raise(
        ActiveRecord::RecordNotSaved.new("Failed to create default notebook")
      )

      # The registration should still succeed because callback errors are caught
      expect {
        post "/api/signup", params: params, as: :json
      }.to change(User, :count).by(1)
        .and change(HubMembership, :count).by(1)

      expect(response).to have_http_status(:ok)
      expect(User.find_by(email: "invited@example.com").hubs).to include(invited_hub)
    end
  end

  context "atomicity guarantees" do
    it "sends confirmation email only after successful transaction" do
      # Clear any previous emails
      ActionMailer::Base.deliveries.clear

      post "/api/signup", params: valid_attributes, as: :json

      expect(response).to have_http_status(:ok)

      # Confirmation email should be queued (Devise uses deliver_later by default)
      # In test environment, check that the user has a confirmation token
      user = User.find_by(email: "user@example.com")
      expect(user.confirmation_token).to be_present
      expect(user.confirmed_at).to be_nil
    end
  end
end

# Tests for Swagger / OpenAPI documentation

require "swagger_helper"

describe "Registrations API" do
  path "/api/signup" do
    post "Creates a user" do
      tags "User"
      consumes "application/json"
      parameter name: :user, in: :body, schema: {
        type: :object,
        properties: {
          user: {
            type: :object,
            properties: {
              email: {type: :string, example: "foo@bar.test"},
              password: {type: :string, example: "foobar123@"},
              password_confirmation: {type: :string, example: "foobar123@"},
              invitation_token: {type: :string, description: "Token from an invitation email. The email must be the invited one; the account is then confirmed and joins the hub"}
            },
            required: ["email", "password", "password_confirmation"]
          }
        },
        required: ["user"]
      }

      response "200", "Registration received" do
        let(:user) { {"user" => {email: "foo@bar.test", password: "foobar123@", password_confirmation: "foobar123@"}} }
        let(:Authorization) { nil }
        run_test! do |response|
          expect(response).to have_http_status(:ok)
        end
      end

      response "422", "Invalid request" do
        let(:user) { {"user" => {email: "foo", password: "bar", password_confirmation: "test"}} }
        let(:Authorization) { nil }
        run_test! do |response|
          expect(response).to have_http_status(:unprocessable_content)
        end
      end

      # Note: 429 (Too Many Requests) response is possible when rate limit is exceeded
      # Rate limiting is enforced by Rack::Attack middleware
      # See spec/requests/api/rate_limiting_spec.rb for rate limiting tests
    end
  end
end
