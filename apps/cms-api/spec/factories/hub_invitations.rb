FactoryBot.define do
  factory :hub_invitation do
    association :hub
    association :invited_by, factory: :user
    email { Faker::Internet.email }
    role { :editor }

    trait :expired do
      after(:create) { |invitation| invitation.update_columns(expires_at: 1.day.ago) }
    end
  end
end
