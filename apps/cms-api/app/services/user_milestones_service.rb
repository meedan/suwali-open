class UserMilestonesService
  include AuditLogQueries

  # The firsts that take a person from invitation to using Suwali, for the platform-admin user page.
  def initialize(user, invitations = HubInvitation.where(email: user.email))
    @user = user
    @invitations = invitations
  end

  def milestones
    invited_at = invitations.map(&:created_at).min
    {
      # Only an invitation that brought them in; one sent to an existing account isn't part of how they arrived.
      invited_at: (invited_at if invited_at && invited_at < user.created_at)&.iso8601,
      account_created_at: user.created_at&.iso8601,
      email_confirmed_at: user.confirmed_at&.iso8601,
      joined_hub_at: joined_hub_at&.iso8601,
      asked_chatbot_at: asked_chatbot_at&.iso8601
    }
  end

  private

  attr_reader :user, :invitations

  # A membership's created_at is when someone asked to join, not when they were let in, so the
  # approval comes from the audit log: an insert already approved (invitations, hub creators) or
  # the update that approved it. Memberships older than the audit log fall back to created_at.
  def joined_hub_at
    from_audit = audit_value(
      "SELECT MIN(CASE WHEN operation = 'INSERT' THEN (new_data->>'created_at')::timestamp ELSE log_timestamp AT TIME ZONE 'UTC' END)
       FROM audit.hub_memberships_log
       WHERE new_data->>'user_id' = ? AND (new_data->>'approved')::boolean
       AND (operation = 'INSERT' OR (operation = 'UPDATE' AND NOT (old_data->>'approved')::boolean))",
      user.id.to_s
    )
    audit_time(from_audit) || user.hub_memberships.approved.minimum(:created_at)
  end

  def asked_chatbot_at
    conversations = Conversation.where(participant: user, platform: :internal).select(:id)
    Message.incoming.where(conversation_id: conversations).minimum(:created_at)
  end
end
