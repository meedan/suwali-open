require "rails_helper"

RSpec.describe HubInvitation, type: :model do
  include ActiveJob::TestHelper

  let(:hub) { create(:hub) }
  let(:admin) { create(:user) }

  before { create(:hub_membership, hub: hub, user: admin, role: :admin) }

  it "is removed with its hub" do
    create(:hub_invitation, hub: hub)

    expect { hub.destroy! }.to change(HubInvitation, :count).by(-1)
  end

  it "keeps the invitation when the inviter is deleted" do
    invitation = create(:hub_invitation, hub: hub, invited_by: admin)

    admin.destroy!

    expect(invitation.reload.invited_by).to be_nil
  end

  describe "creating" do
    it "normalizes the email and sets a token and expiry" do
      invitation = create(:hub_invitation, hub: hub, email: "  Person@Example.COM ")

      expect(invitation.email).to eq("person@example.com")
      expect(invitation.token_digest).to be_present
      expect(invitation.expires_at).to be_within(1.minute).of(HubInvitation::TTL.from_now)
    end

    it "queues the invitation email without a token in the job" do
      expect {
        create(:hub_invitation, hub: hub, email: "person@example.com")
      }.to have_enqueued_mail(HubMailer, :invitation).with(an_instance_of(HubInvitation))
    end

    it "rejects an invalid email" do
      expect(build(:hub_invitation, hub: hub, email: "not-an-email")).not_to be_valid
    end

    it "rejects an email that already has an approved membership" do
      member = create(:user, email: "member@example.com")
      create(:hub_membership, hub: hub, user: member)

      invitation = build(:hub_invitation, hub: hub, email: "MEMBER@example.com")

      expect(invitation).not_to be_valid
      expect(invitation.errors.full_messages).to include(I18n.t(:error_invitation_already_member))
    end

    it "allows inviting someone whose join request is still pending" do
      requester = create(:user, email: "requester@example.com")
      create(:hub_membership, :unapproved, hub: hub, user: requester)

      expect(build(:hub_invitation, hub: hub, email: "requester@example.com")).to be_valid
    end

    it "allows the same email to be invited to another hub" do
      create(:hub_invitation, hub: hub, email: "person@example.com")

      expect(build(:hub_invitation, hub: create(:hub), email: "person@example.com")).to be_valid
    end
  end

  describe ".invite!" do
    it "renews an open invitation for the same email instead of adding one" do
      existing = create(:hub_invitation, :expired, hub: hub, email: "person@example.com", role: :editor)
      old_digest = existing.token_digest

      invitation = hub.hub_invitations.invite!(email: "Person@example.com", role: :admin, invited_by: admin)

      expect(hub.hub_invitations.count).to eq(1)
      expect(invitation.id).to eq(existing.id)
      expect(invitation.token_digest).not_to eq(old_digest)
      expect(invitation.role).to eq("admin")
      expect(invitation).not_to be_expired
    end

    it "refuses to renew for someone who has joined since" do
      create(:hub_invitation, hub: hub, email: "person@example.com")
      create(:hub_membership, hub: hub, user: create(:user, email: "person@example.com"))

      expect {
        hub.hub_invitations.invite!(email: "person@example.com", role: :editor, invited_by: admin)
      }.to raise_error(ActiveRecord::RecordInvalid, /already a member/)
    end

    it "emails the renewed link" do
      create(:hub_invitation, hub: hub, email: "person@example.com")

      expect {
        hub.hub_invitations.invite!(email: "person@example.com", role: :editor, invited_by: admin)
      }.to have_enqueued_mail(HubMailer, :invitation)
    end
  end

  describe "#issue_token!" do
    it "returns a token for the invitation and stores only its digest" do
      invitation = create(:hub_invitation, hub: hub)

      token = invitation.issue_token!

      expect(invitation.reload.token_digest).not_to eq(token)
      expect(HubInvitation.find_active_by_token(token)).to eq(invitation)
    end

    it "stops working once the link is renewed" do
      invitation = create(:hub_invitation, hub: hub)
      token = invitation.issue_token!

      invitation.renew_link
      invitation.save!

      expect(HubInvitation.find_active_by_token(token)).to be_nil
    end
  end

  describe ".find_active_by_token" do
    it "finds an invitation by its raw token" do
      invitation = create(:hub_invitation, hub: hub)
      token = invitation.issue_token!

      expect(HubInvitation.find_active_by_token(token)).to eq(invitation)
    end

    it "ignores expired, accepted, and unknown tokens" do
      expired = create(:hub_invitation, :expired, hub: hub)
      accepted = create(:hub_invitation, hub: hub, accepted_at: Time.current)

      expect(HubInvitation.find_active_by_token(expired.issue_token!)).to be_nil
      expect(HubInvitation.find_active_by_token(accepted.issue_token!)).to be_nil
      expect(HubInvitation.find_active_by_token("unknown")).to be_nil
      expect(HubInvitation.find_active_by_token(nil)).to be_nil
    end

    it "ignores an invitation to a hub being deleted" do
      invitation = create(:hub_invitation, hub: hub)
      token = invitation.issue_token!
      hub.update_columns(deletion_in_progress: true)

      expect(HubInvitation.find_active_by_token(token)).to be_nil
    end
  end

  describe "#accept!" do
    let(:user) { create(:user, email: "person@example.com") }
    let!(:invitation) { create(:hub_invitation, hub: hub, email: "person@example.com", role: :admin, invited_by: admin) }

    it "creates an approved membership with the invited role" do
      membership = invitation.accept!(user)

      expect(membership).to be_approved
      expect(membership.role).to eq("admin")
      expect(invitation.reload.accepted_at).to be_present
    end

    it "matches the email whatever its case" do
      user.update_columns(email: "Person@Example.com")

      expect { invitation.accept!(user) }.to change(HubMembership, :count).by(1)
    end

    it "does not email the admins or a request-approved welcome" do
      # An editor role, since admin memberships never email the admins anyway.
      invitation.update!(role: :editor)

      expect { invitation.accept!(user) }.not_to have_enqueued_mail(HubMailer)
    end

    it "approves a pending join request with the invited role" do
      pending = create(:hub_membership, :unapproved, hub: hub, user: user)

      expect { invitation.accept!(user) }.not_to have_enqueued_mail(HubMailer, :welcome_new_member)

      expect(pending.reload).to be_approved
      expect(pending.role).to eq("admin")
    end

    it "keeps an existing approved membership as it is" do
      existing = create(:hub_membership, hub: hub, user: user, role: :editor)

      expect(invitation.accept!(user)).to eq(existing)
      expect(existing.reload.role).to eq("editor")
      expect(invitation.reload.accepted_at).to be_present
    end

    it "refuses a user with another email" do
      other = create(:user, email: "other@example.com")

      expect { invitation.accept!(other) }.to raise_error(HubInvitation::EmailMismatch)
      expect(hub.hub_memberships.where(user: other)).to be_empty
    end

    it "refuses an expired invitation" do
      invitation.update_columns(expires_at: 1.minute.ago)

      expect { invitation.accept!(user) }.to raise_error(HubInvitation::NotAcceptable)
    end

    it "refuses an invitation that was already accepted" do
      invitation.accept!(user)

      expect { invitation.accept!(user) }.to raise_error(HubInvitation::NotAcceptable)
    end

    it "refuses an invitation to a hub being deleted" do
      hub.update_columns(deletion_in_progress: true)

      expect { invitation.accept!(user) }.to raise_error(HubInvitation::NotAcceptable)
    end
  end
end
