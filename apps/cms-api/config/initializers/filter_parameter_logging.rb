# Be sure to restart your server when you modify this file.

# Configure parameters to be partially matched (e.g. passw matches password) and filtered from the log file.
# Use this to limit dissemination of sensitive information.
# See the ActiveSupport::ParameterFilter documentation for supported notations and behaviors.
twilio_phone_numbers = /\A(From|To)\z/
telegram_and_whatsapp_users = /\.(from|to|chat|forward_from|forward_origin|contact)\z/i
whatsapp_hidden_number_users = /\.(
  messages\.(from_user_id|from_parent_user_id) |
  contacts\.(user_id|parent_user_id|profile) |
  statuses\.(recipient_user_id|recipient_parent_user_id)
)\z/x
whatsapp_shared_contacts = /\.messages\.contacts\z/
shared_locations = /\.(location|venue)\z/

Rails.application.config.filter_parameters += [
  :passw, :secret, :token, :_key, :crypt, :salt, :certificate, :otp, :ssn,
  :email, :phone, :credential, :wa_id, :recipient_id,
  twilio_phone_numbers, telegram_and_whatsapp_users, whatsapp_hidden_number_users, whatsapp_shared_contacts,
  shared_locations
]
