require "rails_helper"

RSpec.describe "Hub Invitations API", type: :request do
  let!(:admin) { create(:user) }
  let!(:editor) { create(:user) }
  let!(:hub) { create(:hub) }
  let(:headers) { auth_headers_for(admin) }

  before do
    create(:hub_membership, hub: hub, user: admin, role: :admin)
    create(:hub_membership, hub: hub, user: editor, role: :editor)
  end

  describe "listing invitations" do
    let!(:open_invitation) { create(:hub_invitation, hub: hub, invited_by: admin, email: "open@example.com") }
    let!(:expired_invitation) { create(:hub_invitation, :expired, hub: hub, email: "expired@example.com") }

    before do
      create(:hub_invitation, hub: hub, email: "accepted@example.com", accepted_at: Time.current)
      create(:hub_invitation, email: "elsewhere@example.com")
    end

    it "lists the hub's pending invitations, expired ones included" do
      get "/api/hubs/#{hub.id}/invitations", headers: headers

      expect(response).to have_http_status(:ok)
      json = response.parsed_body
      expect(json.map { |i| i["email"] }).to contain_exactly("open@example.com", "expired@example.com")
      expect(json.find { |i| i["email"] == "expired@example.com" }["expired"]).to be(true)
      expect(json.find { |i| i["email"] == "open@example.com" }["invited_by"]["id"]).to eq(admin.id)
    end

    it "never exposes the token" do
      get "/api/hubs/#{hub.id}/invitations", headers: headers

      expect(response.parsed_body.flat_map(&:keys)).not_to include("token", "token_digest")
    end

    it "doesn't reveal whether an invited email has an account" do
      create(:user, email: "open@example.com")

      get "/api/hubs/#{hub.id}/invitations", headers: headers

      expect(response.parsed_body.flat_map(&:keys)).not_to include("user_id")
    end

    it "forbids editors" do
      get "/api/hubs/#{hub.id}/invitations", headers: auth_headers_for(editor)

      expect(response).to have_http_status(:forbidden)
    end

    it "returns not found for non-members" do
      get "/api/hubs/#{hub.id}/invitations", headers: auth_headers_for(create(:user))

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "inviting someone" do
    it "creates an invitation and emails it" do
      expect {
        post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: "New@Example.com", role: "admin"}}, headers: headers, as: :json
      }.to change(hub.hub_invitations, :count).by(1)
        .and have_enqueued_mail(HubMailer, :invitation)

      expect(response).to have_http_status(:created)
      json = response.parsed_body
      expect(json["email"]).to eq("new@example.com")
      expect(json["role"]).to eq("admin")
      expect(json.keys).not_to include("token", "token_digest")
    end

    it "defaults to the editor role" do
      post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: "new@example.com"}}, headers: headers, as: :json

      expect(response.parsed_body["role"]).to eq("editor")
    end

    it "renews an existing invitation for the same email" do
      existing = create(:hub_invitation, :expired, hub: hub, email: "new@example.com")

      expect {
        post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: "new@example.com"}}, headers: headers, as: :json
      }.not_to change(HubInvitation, :count)

      expect(response).to have_http_status(:created)
      expect(existing.reload).not_to be_expired
    end

    it "rejects an invalid email" do
      post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: "nope"}}, headers: headers, as: :json

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"]).to eq([HubInvitation.new.errors.full_message(:email, I18n.t("errors.messages.invalid"))])
    end

    it "rejects an invalid role" do
      post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: "new@example.com", role: "owner"}}, headers: headers, as: :json

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"]).to eq([HubInvitation.new.errors.full_message(:role, I18n.t("errors.messages.inclusion"))])
    end

    it "rejects someone who is already a member" do
      post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: editor.email}}, headers: headers, as: :json

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"]).to include(I18n.t(:error_invitation_already_member))
    end

    it "forbids editors" do
      expect {
        post "/api/hubs/#{hub.id}/invitations", params: {invitation: {email: "new@example.com"}}, headers: auth_headers_for(editor), as: :json
      }.not_to change(HubInvitation, :count)

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "resending an invitation" do
    let!(:invitation) { create(:hub_invitation, :expired, hub: hub, email: "new@example.com") }

    it "renews the link and emails it again" do
      old_digest = invitation.token_digest

      expect {
        post "/api/hubs/#{hub.id}/invitations/#{invitation.id}/resend", headers: headers
      }.to have_enqueued_mail(HubMailer, :invitation)

      expect(response).to have_http_status(:ok)
      invitation.reload
      expect(invitation.token_digest).not_to eq(old_digest)
      expect(invitation).not_to be_expired
      expect(invitation.invited_by).to eq(admin)
    end

    it "refuses once the person has joined" do
      create(:hub_membership, hub: hub, user: create(:user, email: "new@example.com"))

      expect {
        post "/api/hubs/#{hub.id}/invitations/#{invitation.id}/resend", headers: headers
      }.not_to have_enqueued_mail(HubMailer, :invitation)

      expect(response).to have_http_status(:unprocessable_content)
    end

    it "returns not found for an accepted invitation" do
      invitation.update_columns(accepted_at: Time.current)

      post "/api/hubs/#{hub.id}/invitations/#{invitation.id}/resend", headers: headers

      expect(response).to have_http_status(:not_found)
    end

    it "returns not found for another hub's invitation" do
      other = create(:hub_invitation)

      post "/api/hubs/#{hub.id}/invitations/#{other.id}/resend", headers: headers

      expect(response).to have_http_status(:not_found)
    end

    it "forbids editors" do
      post "/api/hubs/#{hub.id}/invitations/#{invitation.id}/resend", headers: auth_headers_for(editor)

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "revoking an invitation" do
    let!(:invitation) { create(:hub_invitation, hub: hub) }

    it "removes it" do
      expect {
        delete "/api/hubs/#{hub.id}/invitations/#{invitation.id}", headers: headers
      }.to change(HubInvitation, :count).by(-1)

      expect(response).to have_http_status(:ok)
    end

    it "returns not found for an accepted invitation" do
      invitation.update_columns(accepted_at: Time.current)

      expect {
        delete "/api/hubs/#{hub.id}/invitations/#{invitation.id}", headers: headers
      }.not_to change(HubInvitation, :count)

      expect(response).to have_http_status(:not_found)
    end

    it "returns not found for another hub's invitation" do
      other = create(:hub_invitation)

      expect {
        delete "/api/hubs/#{hub.id}/invitations/#{other.id}", headers: headers
      }.not_to change(HubInvitation, :count)

      expect(response).to have_http_status(:not_found)
    end

    it "forbids editors" do
      expect {
        delete "/api/hubs/#{hub.id}/invitations/#{invitation.id}", headers: auth_headers_for(editor)
      }.not_to change(HubInvitation, :count)

      expect(response).to have_http_status(:forbidden)
    end
  end
end

# Tests for Swagger / OpenAPI documentation

require "swagger_helper"

describe "Hub Invitations API" do
  let!(:admin) { create(:user) }
  let!(:hub) { create(:hub) }
  let(:Authorization) do
    token, _ = Warden::JWTAuth::UserEncoder.new.call(admin, :user, nil)
    "Bearer #{token}"
  end
  let(:hub_id) { hub.id }

  before { create(:hub_membership, hub: hub, user: admin, role: :admin) }

  path "/api/hubs/{hub_id}/invitations" do
    get "Lists a hub's pending invitations, expired ones included (admins only)" do
      tags "HubInvitation"
      produces "application/json"
      security [bearerAuth: []]
      parameter name: :hub_id, in: :path, type: :string, description: "Hub ID"

      response "200", "Pending invitations, newest first" do
        before { create(:hub_invitation, hub: hub) }

        run_test!
      end

      response "403", "The user is not an admin of the hub" do
        let(:editor) { create(:user) }
        let(:Authorization) do
          token, _ = Warden::JWTAuth::UserEncoder.new.call(editor, :user, nil)
          "Bearer #{token}"
        end

        before { create(:hub_membership, hub: hub, user: editor, role: :editor) }

        run_test!
      end
    end

    post "Invites someone by email; inviting an email with a pending invitation renews it (admins only)" do
      tags "HubInvitation"
      consumes "application/json"
      produces "application/json"
      security [bearerAuth: []]
      parameter name: :hub_id, in: :path, type: :string, description: "Hub ID"
      parameter name: :body, in: :body, schema: {
        type: :object,
        properties: {
          invitation: {
            type: :object,
            properties: {
              email: {type: :string},
              role: {type: :string, enum: %w[editor admin], description: "Defaults to editor"}
            },
            required: %w[email]
          }
        }
      }

      response "201", "Invitation created and emailed" do
        let(:body) { {invitation: {email: "new@example.com", role: "editor"}} }

        run_test!
      end

      response "422", "Invalid email or role, or the person is already a member" do
        let(:body) { {invitation: {email: "nope"}} }

        run_test!
      end
    end
  end

  path "/api/hubs/{hub_id}/invitations/{id}/resend" do
    post "Renews an invitation's link and expiry and emails it again (admins only)" do
      tags "HubInvitation"
      produces "application/json"
      security [bearerAuth: []]
      parameter name: :hub_id, in: :path, type: :string, description: "Hub ID"
      parameter name: :id, in: :path, type: :integer, description: "Invitation ID"

      response "200", "Invitation renewed and emailed" do
        let(:id) { create(:hub_invitation, hub: hub).id }

        run_test!
      end

      response "404", "No pending invitation with this ID in the hub" do
        let(:id) { create(:hub_invitation).id }

        run_test!
      end
    end
  end

  path "/api/hubs/{hub_id}/invitations/{id}" do
    delete "Revokes an invitation (admins only)" do
      tags "HubInvitation"
      produces "application/json"
      security [bearerAuth: []]
      parameter name: :hub_id, in: :path, type: :string, description: "Hub ID"
      parameter name: :id, in: :path, type: :integer, description: "Invitation ID"

      response "200", "Invitation revoked" do
        let(:id) { create(:hub_invitation, hub: hub).id }

        run_test!
      end
    end
  end
end
