module Api
  class HubInvitationsController < AuthenticatedController
    before_action :set_hub
    before_action :set_invitation, only: [:resend, :destroy]

    def index
      invitations = @hub.hub_invitations.pending.preload(:invited_by).order(created_at: :desc)
      render json: invitations.as_json, status: :ok
    end

    def create
      invitation = @hub.hub_invitations.invite!(email: invitation_params[:email], role: invitation_params[:role].presence || :editor, invited_by: current_user)
      render json: invitation.as_json, status: :created
    end

    def resend
      @invitation.renew_link
      @invitation.update!(invited_by: current_user)
      render json: @invitation.as_json, status: :ok
    end

    def destroy
      @invitation.destroy!
      render json: {message: I18n.t(:message_deleted)}, status: :ok
    end

    private

    def set_hub
      @hub = Hub.find(params[:hub_id])
      require_admin!(@hub)
    end

    def set_invitation
      @invitation = @hub.hub_invitations.pending.find(params[:id])
    end

    def invitation_params
      # nosemgrep: ruby.lang.security.model-attr-accessible.model-attr-accessible -- admin-only endpoint; admins choose the invited role
      params.require(:invitation).permit(:email, :role)
    end
  end
end
