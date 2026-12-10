class HubInvitation < ApplicationRecord
  TTL = 14.days

  class EmailMismatch < StandardError; end

  class NotAcceptable < StandardError; end

  belongs_to :hub
  belongs_to :invited_by, class_name: "User", optional: true

  enum :role, HubMembership.roles, validate: true

  normalizes :email, with: ->(email) { email.strip.downcase }

  validates :email, presence: true, format: {with: URI::MailTo::EMAIL_REGEXP}
  validates :email, uniqueness: {scope: :hub_id, conditions: -> { pending }}, on: :create
  # On every new link, so a renewal can't invite someone who has since joined.
  validate :email_not_already_a_member, if: :will_save_change_to_token_digest?

  before_validation :renew_link, on: :create

  after_commit :send_invitation_email, if: -> { @send_invitation }

  scope :pending, -> { where(accepted_at: nil) }
  scope :accepted, -> { where.not(accepted_at: nil) }
  scope :unexpired, -> { where("hub_invitations.expires_at > ?", Time.current) }
  scope :expired, -> { where("hub_invitations.expires_at <= ?", Time.current) }
  scope :active, -> { pending.unexpired.joins(:hub).where(hubs: {deletion_in_progress: false}) }

  def self.find_active_by_token(token)
    return if token.blank?

    active.find_by(token_digest: Devise.token_generator.digest(self, :token_digest, token.to_s))
  end

  # Re-inviting renews the pending invitation, so an expired link can always be replaced.
  def self.invite!(email:, role:, invited_by:)
    invitation = pending.find_or_initialize_by(email: email)
    invitation.renew_link if invitation.persisted?
    invitation.update!(role: role, invited_by: invited_by)
    invitation
  end

  # Kills earlier links; the mailer issues the sent token so it never sits in job arguments.
  def renew_link
    self.token_digest = Devise.token_generator.generate(self.class, :token_digest).last
    self.expires_at = TTL.from_now
    @send_invitation = true
  end

  def issue_token!
    token, digest = Devise.token_generator.generate(self.class, :token_digest)
    update_column(:token_digest, digest)
    token
  end

  def expired?
    expires_at <= Time.current
  end

  def inviter_name
    invited_by&.name.presence || invited_by&.email
  end

  def email_matches?(other_email)
    other_email.to_s.strip.downcase == email
  end

  def accept!(user)
    raise EmailMismatch unless email_matches?(user.email)

    transaction do
      lock!
      raise NotAcceptable unless accepted_at.nil? && !expired? && !hub.deletion_in_progress?

      membership = hub.hub_memberships.find_or_initialize_by(user: user)
      unless membership.persisted? && membership.approved?
        membership.joined_via_invitation = true
        membership.update!(approved: true, role: role)
      end
      update!(accepted_at: Time.current)
      membership
    end
  end

  def as_json(_options = {})
    {
      id: id,
      email: email,
      role: role,
      invited_by: invited_by && {id: invited_by.id, name: invited_by.name, email: invited_by.email},
      expires_at: expires_at,
      expired: expired?,
      created_at: created_at
    }
  end

  private

  def email_not_already_a_member
    return if email.blank?

    if hub.hub_memberships.approved.joins(:user).where(users: {email: email}).exists?
      errors.add(:base, I18n.t(:error_invitation_already_member))
    end
  end

  def send_invitation_email
    @send_invitation = false
    HubMailer.invitation(self).deliver_later
  end
end
