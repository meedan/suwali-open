module Api
  class RegistrationsController < Devise::RegistrationsController
    respond_to :json

    def create
      build_resource(sign_up_params.except(:invitation_token))
      invitation_token = sign_up_params[:invitation_token].to_s

      # The email is hashed (salted) so it can be correlated across log lines without exposing PII.
      salt = Rails.application.secret_key_base
      email = resource.email.to_s.downcase.strip
      email_hash = Digest::SHA256.hexdigest("#{salt}:#{email}")

      LogService.log(:info, "RegistrationsController", "Registration attempt: email_hash=#{email_hash}")

      if invitation_token.present?
        invitation = HubInvitation.find_active_by_token(invitation_token)
        unless invitation&.email_matches?(email)
          LogService.log(:warn, "RegistrationsController", "Invalid invitation on registration: invitation_id=#{invitation&.id}, email_hash=#{email_hash}")
          return render json: {errors: [I18n.t(:error_invitation_invalid)]}, status: :unprocessable_content
        end
      end

      # Prevent user enumeration: if the email is already taken, send a notification email instead of revealing the account exists.
      existing_user = User.find_by(email: email)
      # The invitation proves the address, so it can claim an account that was never confirmed.
      if existing_user && invitation && !existing_user.confirmed?
        existing_user.assign_attributes(sign_up_params.slice(:password, :password_confirmation))
        self.resource = existing_user
      elsif existing_user
        LogService.log(:info, "RegistrationsController", "Registration attempted for existing email: email_hash=#{email_hash}")
        UserMailer.account_exists(existing_user).deliver_later
        return render json: {message: I18n.t(:message_registration_check_email)}, status: :ok
      end

      begin
        ActiveRecord::Base.transaction do
          # The invitation was emailed to this address, which confirms it.
          resource.skip_confirmation! if invitation
          resource.save!
          LogService.log(:info, "RegistrationsController", "User created: user_id=#{resource.id}, email_hash=#{email_hash}")

          if invitation
            invitation.accept!(resource)
            LogService.log(:info, "RegistrationsController", "Invitation accepted: invitation_id=#{invitation.id}, user_id=#{resource.id}, hub_id=#{invitation.hub_id}")
          end
        end

        LogService.log(:info, "RegistrationsController", "Registration successful: user_id=#{resource.id}, email_hash=#{email_hash}")
        message = invitation ? :message_registration_invitation_accepted : :message_registration_check_email
        render json: {message: I18n.t(message)}, status: :ok
      rescue HubInvitation::NotAcceptable, HubInvitation::EmailMismatch
        clean_up_passwords resource
        render json: {errors: [I18n.t(:error_invitation_invalid)]}, status: :unprocessable_content
      rescue ActiveRecord::RecordInvalid, ActiveRecord::RecordNotSaved => e
        errors = e.record ? e.record.errors.full_messages : [e.message]
        LogService.log(:error, "RegistrationsController", "Registration failed: errors=#{errors}, email_hash=#{email_hash}")
        Sentry.capture_exception(e) if defined?(Sentry)
        clean_up_passwords resource
        render json: {errors: errors}, status: :unprocessable_content
      end
    end

    private

    def sign_up_params
      params.require(:user).permit(
        :email,
        :password,
        :password_confirmation,
        :invitation_token
      )
    end
  end
end
