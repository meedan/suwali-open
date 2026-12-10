require "rails_helper"

RSpec.describe "Invitations API", type: :request do
  let!(:admin) { create(:user, name: "Ada Admin") }
  let!(:hub) { create(:hub, name: "Newsroom") }
  let!(:invitation) { create(:hub_invitation, hub: hub, invited_by: admin, email: "person@example.com", role: :admin) }
  let!(:token) { invitation.issue_token! }

  before { create(:hub_membership, hub: hub, user: admin, role: :admin) }

  describe "looking up an invitation" do
    it "describes it without signing in" do
      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response).to have_http_status(:ok)
      json = response.parsed_body
      expect(json["email"]).to eq("person@example.com")
      expect(json["role"]).to eq("admin")
      expect(json["hub"]).to include("id" => hub.id, "name" => "Newsroom")
      expect(json["invited_by_name"]).to eq("Ada Admin")
      expect(json["invited_by_email"]).to eq(admin.email)
      expect(json["account_exists"]).to be(false)
    end

    it "leaves out the inviter's name when they have none" do
      admin.update!(name: "")

      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response.parsed_body["invited_by_name"]).to be_nil
      expect(response.parsed_body["invited_by_email"]).to eq(admin.email)
    end

    it "leaves out the inviter once their account is gone" do
      invitation.update_column(:invited_by_id, nil)

      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response.parsed_body["invited_by_name"]).to be_nil
      expect(response.parsed_body["invited_by_email"]).to be_nil
    end

    it "says when the invited email already has an account" do
      create(:user, email: "Person@Example.com")

      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response.parsed_body["account_exists"]).to be(true)
    end

    it "says there is no account when the invited email's account was never confirmed" do
      create(:user, email: "person@example.com", confirmed_at: nil)

      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response.parsed_body["account_exists"]).to be(false)
    end

    it "returns not found for an unknown token" do
      post "/api/invitations/lookup", params: {token: "unknown"}, as: :json

      expect(response).to have_http_status(:not_found)
      expect(response.parsed_body["errors"]).to eq([I18n.t(:error_invitation_invalid)])
    end

    it "returns not found for an expired invitation" do
      invitation.update_columns(expires_at: 1.minute.ago)

      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response).to have_http_status(:not_found)
    end

    it "returns not found for a hub being deleted" do
      hub.update_columns(deletion_in_progress: true)

      post "/api/invitations/lookup", params: {token: token}, as: :json

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "accepting an invitation" do
    let!(:user) { create(:user, email: "person@example.com") }

    it "adds the signed-in user to the hub with the invited role" do
      post "/api/invitations/accept", params: {token: token}, headers: auth_headers_for(user), as: :json

      expect(response).to have_http_status(:ok)
      json = response.parsed_body
      expect(json["hub_membership"]).to include("hub_id" => hub.id, "role" => "admin", "approved" => true)
      expect(json["user"]["hubs"].map { |h| h["id"] }).to include(hub.id)
      expect(invitation.reload.accepted_at).to be_present
    end

    it "can't be used twice" do
      post "/api/invitations/accept", params: {token: token}, headers: auth_headers_for(user), as: :json
      post "/api/invitations/accept", params: {token: token}, headers: auth_headers_for(user), as: :json

      expect(response).to have_http_status(:not_found)
    end

    it "refuses a user signed in with another email" do
      other = create(:user, email: "other@example.com")

      post "/api/invitations/accept", params: {token: token}, headers: auth_headers_for(other), as: :json

      expect(response).to have_http_status(:forbidden)
      expect(response.parsed_body["errors"]).to eq([I18n.t(:error_invitation_email_mismatch)])
      expect(hub.users).not_to include(other)
      expect(invitation.reload.accepted_at).to be_nil
    end

    it "returns not found for an expired invitation" do
      invitation.update_columns(expires_at: 1.minute.ago)

      post "/api/invitations/accept", params: {token: token}, headers: auth_headers_for(user), as: :json

      expect(response).to have_http_status(:not_found)
      expect(hub.users).not_to include(user)
    end

    it "returns not found when the invitation stops being acceptable after it was found" do
      allow(HubInvitation).to receive(:find_active_by_token).and_return(invitation)
      allow(invitation).to receive(:accept!).and_raise(HubInvitation::NotAcceptable)

      post "/api/invitations/accept", params: {token: token}, headers: auth_headers_for(user), as: :json

      expect(response).to have_http_status(:not_found)
      expect(response.parsed_body["errors"]).to eq([I18n.t(:error_invitation_invalid)])
    end

    it "requires signing in" do
      post "/api/invitations/accept", params: {token: token}, as: :json

      expect(response).to have_http_status(:unauthorized)
    end
  end
end

# Tests for Swagger / OpenAPI documentation

require "swagger_helper"

describe "Invitations API" do
  let!(:hub) { create(:hub) }
  let!(:invitation) { create(:hub_invitation, hub: hub, email: "person@example.com") }
  let!(:token) { invitation.issue_token! }

  path "/api/invitations/lookup" do
    post "Describes the invitation an emailed token belongs to; no sign-in needed" do
      tags "Invitation"
      consumes "application/json"
      produces "application/json"
      parameter name: :body, in: :body, schema: {
        type: :object,
        properties: {token: {type: :string, description: "The token from the invitation email"}},
        required: %w[token]
      }

      let(:Authorization) { nil }

      response "200", "The invited email and role, the hub, who sent it, and whether the email already has an account" do
        let(:body) { {token: token} }

        run_test!
      end

      response "404", "Unknown, expired or already accepted invitation" do
        let(:body) { {token: "unknown"} }

        run_test!
      end
    end
  end

  path "/api/invitations/accept" do
    post "Accepts an invitation for the signed-in user, whose email must be the invited one" do
      tags "Invitation"
      consumes "application/json"
      produces "application/json"
      security [bearerAuth: []]
      parameter name: :body, in: :body, schema: {
        type: :object,
        properties: {token: {type: :string, description: "The token from the invitation email"}},
        required: %w[token]
      }

      let(:body) { {token: token} }

      response "200", "Membership created or approved, with the user's hubs" do
        let(:Authorization) do
          user = create(:user, email: "person@example.com")
          "Bearer #{Warden::JWTAuth::UserEncoder.new.call(user, :user, nil).first}"
        end

        run_test!
      end

      response "403", "Signed in with a different email than the invited one" do
        let(:Authorization) do
          "Bearer #{Warden::JWTAuth::UserEncoder.new.call(create(:user), :user, nil).first}"
        end

        run_test!
      end

      response "404", "Unknown, expired or already accepted invitation" do
        let(:body) { {token: "unknown"} }
        let(:Authorization) do
          "Bearer #{Warden::JWTAuth::UserEncoder.new.call(create(:user), :user, nil).first}"
        end

        run_test!
      end
    end
  end
end
