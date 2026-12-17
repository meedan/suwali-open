require "rails_helper"

RSpec.describe HubMailer, type: :mailer do
  describe "join_request" do
    let(:hub) { create(:hub) }
    let!(:admin_membership) { create(:hub_membership, hub: hub, role: :admin) }
    let(:admin_email) { hub.admins.first.email }
    let(:user) { create(:user) }

    before do
      ActionMailer::Base.deliveries.clear
    end

    it "sends join request email to hub admins" do
      mail = HubMailer.join_request(hub, user)

      expect(mail.to).to eq([admin_email])
      expect(mail.subject).to match(/New join request/i)
      expect(mail.body.encoded).to include(hub.name)
      expect(mail.body.encoded).to include(
        "#{ENV.fetch("FRONTEND_URL", "http://localhost:5173")}/hub/#{hub.id}/dashboard?hubSettings=team"
      )
    end
  end

  describe "invitation" do
    let(:hub) { create(:hub, name: "Newsroom") }
    let(:inviter) { create(:user, name: "Ada <b>Admin</b>") }
    let(:invitation) { create(:hub_invitation, hub: hub, invited_by: inviter, email: "person@example.com") }

    it "sends a working invitation link to the invited email" do
      mail = HubMailer.invitation(invitation)

      expect(mail.to).to eq(["person@example.com"])
      expect(mail.subject).to eq("You’re invited to join Newsroom on Suwali")
      url_prefix = Regexp.escape("#{ENV.fetch("FRONTEND_URL", "http://localhost:5173")}/invite?token=")
      token = mail.body.encoded[%r{#{url_prefix}([\w-]+)}, 1]
      expect(HubInvitation.find_active_by_token(token)).to eq(invitation)
    end

    it "shows the full link as well as the button" do
      mail = HubMailer.invitation(invitation)

      url = mail.body.encoded[%r{href="([^"]*/invite\?token=[\w-]+)"}, 1]
      expect(mail.body.encoded).to include(">#{url}</a>")
    end

    it "names the hub to ask for a new invitation" do
      expect(HubMailer.invitation(invitation).body.encoded).to include("ask an admin of Newsroom to send a new one")
    end

    it "names the inviter by email when they have no name" do
      inviter.update!(name: "")

      expect(HubMailer.invitation(invitation).body.encoded).to include("<strong>#{inviter.email}</strong> invited you")
    end

    it "sends nothing once the invitation was accepted" do
      invitation.update_columns(accepted_at: Time.current)

      expect(HubMailer.invitation(invitation).message).to be_a(ActionMailer::Base::NullMail)
    end

    it "escapes the inviter's name" do
      mail = HubMailer.invitation(invitation)

      expect(mail.body.encoded).to include("Ada &lt;b&gt;Admin&lt;/b&gt;")
      expect(mail.body.encoded).not_to include("<b>Admin</b>")
    end

    it "leaves the inviter out once they are gone" do
      invitation.update_columns(invited_by_id: nil)

      mail = HubMailer.invitation(invitation.reload)

      expect(mail.body.encoded).to include("You’ve been invited to join")
    end
  end

  describe "welcome_new_member" do
    let(:hub) { create(:hub) }
    let(:user) { create(:user) }

    before do
      ActionMailer::Base.deliveries.clear
    end

    it "sends welcome email to new member" do
      mail = HubMailer.welcome_new_member(hub, user)

      expect(mail.to).to eq([user.email])
      expect(mail.subject).to match(/Welcome to #{hub.name}/i)
      expect(mail.body.encoded).to include(hub.name)
      expect(mail.body.encoded).to include("#{ENV.fetch("FRONTEND_URL", "http://localhost:5173")}/hub/#{hub.id}/dashboard")
    end
  end

  describe "trial emails" do
    let(:user) { create(:user, name: "Jane") }
    let(:support_email) { ENV.fetch("SUPPORT_EMAIL", "support@suwali.io") }
    let(:demo_link) { AppInfo.schedule_demo_link }

    before do
      ActionMailer::Base.deliveries.clear
    end

    describe "trial_welcome" do
      it "sends to user with correct subject and body" do
        mail = HubMailer.trial_welcome(user.email, user.name, "Newsroom")

        expect(mail.to).to eq([user.email])
        expect(mail.subject).to eq(I18n.t("mailer_hub_trial_welcome_subject"))
        expect(mail.body.encoded).to include("Jane")
        expect(mail.body.encoded).to include(support_email)
        expect(mail.body.encoded).to include(demo_link)
      end
    end

    describe "trial_halfway" do
      it "sends to user with correct subject and body" do
        mail = HubMailer.trial_halfway(user.email, user.name, "Newsroom")

        expect(mail.to).to eq([user.email])
        expect(mail.subject).to eq(I18n.t("mailer_hub_trial_halfway_subject"))
        expect(mail.body.encoded).to include("Jane")
        expect(mail.body.encoded).to include("suwali.io/resources/#set-up-personalization")
      end
    end

    describe "trial_one_week_left" do
      it "sends to user with correct subject and body" do
        mail = HubMailer.trial_one_week_left(user.email, user.name, "Newsroom")

        expect(mail.to).to eq([user.email])
        expect(mail.subject).to eq(I18n.t("mailer_hub_trial_one_week_left_subject"))
        expect(mail.body.encoded).to include("suwali.io/resources/#connect-whatsapp")
      end
    end

    describe "trial_three_days_left" do
      it "sends to user with correct subject and body" do
        mail = HubMailer.trial_three_days_left(user.email, user.name, "Newsroom")

        expect(mail.to).to eq([user.email])
        expect(mail.subject).to eq(I18n.t("mailer_hub_trial_three_days_left_subject"))
        expect(mail.body.encoded).to include("read only experience")
      end
    end

    describe "trial_ends_tomorrow" do
      it "sends to user with correct subject and body" do
        mail = HubMailer.trial_ends_tomorrow(user.email, user.name, "Newsroom")

        expect(mail.to).to eq([user.email])
        expect(mail.subject).to eq(I18n.t("mailer_hub_trial_ends_tomorrow_subject"))
        expect(mail.body.encoded).to include("ends tomorrow")
      end
    end

    describe "trial_hub_deleted" do
      it "sends to user with correct subject and no greeting" do
        mail = HubMailer.trial_hub_deleted(user.email, user.name, "Newsroom")

        expect(mail.to).to eq([user.email])
        expect(mail.subject).to eq("Newsroom has been removed from Suwali")
        expect(mail.body.encoded).to include("Your free trial of Newsroom has ended")
        expect(mail.body.encoded).not_to include("Jane")
      end

      it "escapes the hub's name" do
        mail = HubMailer.trial_hub_deleted(user.email, user.name, "News <b>Desk</b>")

        expect(mail.body.encoded).to include("News &lt;b&gt;Desk&lt;/b&gt;")
        expect(mail.body.encoded).not_to include("<b>Desk</b>")
      end
    end

    it "sends from SALES_EMAIL_FROM" do
      allow(ENV).to receive(:fetch).and_call_original
      allow(ENV).to receive(:fetch).with("SALES_EMAIL_FROM", anything).and_return("sales@suwali.io")

      mail = HubMailer.trial_welcome(user.email, user.name, "Newsroom")
      expect(mail.from).to eq(["sales@suwali.io"])
    end

    it "falls back to email when user has no name" do
      user_no_name = create(:user, name: "")
      mail = HubMailer.trial_welcome(user_no_name.email, user_no_name.name, "Newsroom")

      expect(mail.body.encoded).to include(user_no_name.email)
    end
  end
end
