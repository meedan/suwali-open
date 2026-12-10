module Api
  # The emailed token is the authorization, sent in the body to keep it out of request logs.
  class InvitationsController < AuthenticatedController
    skip_before_action :authenticate_user!, only: :lookup
    skip_hub_authorization :lookup, :accept

    before_action :set_invitation

    def lookup
      render json: {
        email: @invitation.email,
        role: @invitation.role,
        expires_at: @invitation.expires_at,
        hub: {id: @invitation.hub_id, name: @invitation.hub.name, profile_picture_url: @invitation.hub.profile_picture_url},
        invited_by_name: @invitation.invited_by&.name.presence,
        invited_by_email: @invitation.invited_by&.email,
        # Unconfirmed accounts can't sign in, so they sign up again with the token.
        account_exists: User.where(email: @invitation.email).where.not(confirmed_at: nil).exists?
      }, status: :ok
    end

    def accept
      membership = @invitation.accept!(current_user)
      LogService.log(:info, "InvitationsController", "Invitation accepted: invitation_id=#{@invitation.id}, hub_id=#{@invitation.hub_id}, user_id=#{current_user.id}")
      render json: {hub_membership: membership.as_json, user: current_user.as_json(include_hubs: true)}, status: :ok
    rescue HubInvitation::EmailMismatch
      render json: {errors: [I18n.t(:error_invitation_email_mismatch)]}, status: :forbidden
    rescue HubInvitation::NotAcceptable
      render_invalid_invitation
    end

    private

    def set_invitation
      @invitation = HubInvitation.find_active_by_token(params[:token])
      render_invalid_invitation if @invitation.nil?
    end

    def render_invalid_invitation
      render json: {errors: [I18n.t(:error_invitation_invalid)]}, status: :not_found
    end
  end
end
