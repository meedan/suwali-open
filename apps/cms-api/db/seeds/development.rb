require "yaml"

module Seeds
  extend self

  class DemoHub
    attr_accessor :data, :users, :external_users, :sources, :notebooks, :notes, :messages, :messaging_integrations
    attr_reader :organization, :hub

    def initialize(data)
      @data = data
      @organization = create_organization
      @hub = create_hub
      @users = create_users
      @messages = []
    end

    def create_organization
      attrs = @data["organization"]
      Organization.find_or_create_by!(attrs)
    end

    def create_hub
      profile_picture = @data["hub"].delete("profile_picture")
      contribution_code = @data["hub"].delete("contribution_code")
      allowed_features = @data["hub"].delete("allowed_features")
      @trial_ended_days_ago = @data["hub"].delete("trial_ended_days_ago")
      @preload_inline = @data["hub"].delete("preload_inline")
      @welcome_message = @data["hub"].delete("welcome_message")
      created_days_ago = @data["hub"].delete("created_days_ago")
      paid_plan = @data["hub"].delete("paid_plan")
      @canceled_days_ago = @data["hub"].delete("canceled_days_ago")
      @deleted = @data["hub"].delete("deleted")
      # Just past the grace period, so the daily job would delete it today
      @canceled_days_ago ||= (Hub.trial_length + Hub.trial_deletion_grace_period).in_days.to_i + 1 if @deleted
      attrs = @data["hub"]
      attrs["organization"] = @organization
      if created_days_ago
        attrs["created_at"] = attrs["trial_started_at"] = created_days_ago.to_i.days.ago
        attrs["trial_ends_at"] = attrs["created_at"] + Hub.trial_length
      end

      hub = @organization.hubs.find_by(name: attrs["name"])
      if hub.nil?
        hub = Hub.create!(attrs)
        attach_profile_picture(hub, profile_picture)
        hub.contribution_code = contribution_code if contribution_code.present?
        hub.allowed_features = allowed_features if allowed_features.present?
        hub.save!
        # Backdated, and written only when the hub is created, so the audit log has the conversion once, on its date
        hub.update_columns(plan: paid_plan, trial_started_at: nil, trial_ends_at: nil, updated_at: hub.created_at + Hub.trial_length) if paid_plan
      elsif @trial_ended_days_ago || @canceled_days_ago
        # An expired trial blocks creating content, so reopen it until the hub is populated again
        hub.update_columns(trial_started_at: Time.current, trial_ends_at: Time.current + Hub.trial_length)
      end
      hub
    end

    # Both dates move on every run, so a reseed keeps the hub inside the deletion grace period. update_columns skips the
    # callback that turns trial emails off when the dates change; a lapsed trial had them on, and got every one.
    def expire_trial
      ends_at = @trial_ended_days_ago.to_i.days.ago
      started_at = ends_at - Hub.trial_length
      sent = ["trial_welcome", *SendTrialDripEmailsWorker::MILESTONES.map(&:first).reverse]
      @hub.update_columns(trial_started_at: started_at, trial_ends_at: ends_at, created_at: started_at, trial_emails_enabled: true, trial_emails_sent: sent)
      date_default_notebooks
    end

    # Each member's default notebook dates from when they joined
    def date_default_notebooks
      @hub.notebooks.where(name: I18n.t(:default_notebook_name)).includes(:user).find_each do |notebook|
        notebook.update_columns(created_at: notebook.user.created_at, updated_at: notebook.user.created_at)
      end
    end

    # A platform admin cancels by moving the hub to free, which starts a fresh trial and, through the date change,
    # turns trial emails off. The plan change is written once and backdated; every run re-dates the trial, so a reseed
    # keeps the hub inside the deletion grace period.
    def cancel_plan
      canceled_at = @canceled_days_ago.to_i.days.ago
      trial = {trial_started_at: canceled_at, trial_ends_at: canceled_at + Hub.trial_length}
      if @hub.premium?
        @hub.update_columns(plan: "free", updated_at: canceled_at, trial_emails_enabled: false, **trial)
      else
        @hub.update_columns(trial)
      end
      date_paid_history(canceled_at)
    end

    # Members, the preloaded source and documents date from the paid months, not from the seed run. Sources end
    # paused, as the ingestion job leaves them once the trial has ended.
    def date_paid_history(canceled_at)
      @users.each { |user| user.update_columns(created_at: @hub.created_at) if user.created_at > @hub.created_at }
      date_default_notebooks
      @hub.sources.each do |source|
        source.update_columns(created_at: @hub.created_at) if source.preloaded?
        source.update_columns(last_synced_at: source.last_synced_at && canceled_at, active: false)
        source.documents.update_all(["created_at = LEAST(GREATEST(COALESCE(published_at, ?), ?), ?), updated_at = ?", source.created_at, source.created_at, canceled_at, canceled_at])
      end
    end

    # As the daily job does once a canceled hub's trial has lapsed past the grace period
    def delete_hub
      HubDeletionWorker.new.perform(@hub.id)
    end

    # The preload job runs here rather than in the background, so the document lands before the trial ends
    def preload_document
      HubPreloadWorker.new.perform(@hub.id)
    rescue => e
      LogService.log(:warn, "Seeds", "Seeding #{@hub.name} without its preloaded document: #{e.message}")
    end

    def ingest(source)
      SourceIngestionWorker.new.perform(source.id)
    rescue => e
      LogService.log(:warn, "Seeds", "Seeding #{@hub.name} without #{source.name}'s documents: #{e.message}")
    end

    def attach_profile_picture(entity, filename)
      unless filename.blank? || entity.profile_picture.attached?
        entity.profile_picture.attach(
          io: File.open(Rails.root.join("db/seeds/files/#{filename}")),
          filename: filename,
          content_type: "image/png"
        )
      end
    end

    def confirm(user)
      user.confirm unless user.confirmed?
    end

    def add_to_hub(user, role: nil, approved: true)
      unless @hub.users.include?(user)
        # A canceled hub's members joined when it was created; dated on insert, which the audit log records
        joined = {created_at: @hub.created_at} if @canceled_days_ago
        membership = HubMembership.create!(user: user, hub: @hub, approved: approved, **joined.to_h)
        membership.update!(role: role) if role.present?
      end
    end

    def create_users
      @data["users"].map do |attrs|
        profile_picture = attrs.delete("profile_picture")
        not_confirmed = attrs.delete("not_confirmed")
        admin = attrs.delete("admin")
        approved = attrs.delete("approved")
        inactive_days = attrs.delete("inactive_days")

        user = User.where(email: attrs["email"]).first_or_create!(attrs)
        attach_profile_picture(user, profile_picture)
        confirm(user) unless not_confirmed.present?
        add_to_hub(user, role: (admin ? :admin : nil), approved: approved.nil? || approved)
        seed_activity(user, inactive_days)
        user
      end
    end

    def seed_activity(user, inactive_days)
      return unless user.confirmed?
      return if user.last_active_at.present? && user.last_active_at >= user.created_at

      at = (inactive_days || rand(0..3)).to_i.days.ago
      attrs = {last_login_at: at, last_active_at: at}
      attrs[:created_at] = at - 1.week if user.created_at > at
      user.update_columns(attrs)
    end

    def create_external_users
      @external_users = @data["external_users"].map do |attrs|
        attrs["hub"] = @hub

        @hub.external_users.where(external_id: attrs["external_id"], platform: attrs["platform"]).first_or_create!(attrs)
      end
    end

    def create_sources
      @sources = @data["sources"].map do |attrs|
        attrs["hub"] = @hub
        deleted_documents = attrs.delete("deleted_documents")

        if attrs["source_type"] == "json_api"
          next unless ENV[attrs["config"]["query_params"]["api-key"]].present?
          attrs["config"]["query_params"]["api-key"] = ENV[attrs["config"]["query_params"]["api-key"]]
          attrs["config"]["query_params"]["to-date"] = Time.now.yesterday.strftime("%Y-%m-%d")
        end

        # Seed data skips the ownership check: mint the receipt that verifying the site would return
        if attrs["source_type"] == "wordpress_api"
          site_url = attrs["config"]["site_url"]
          api_base = Source.new(attrs).handler.api_base
          attrs["ownership_receipt"] = SourceIngestors::WordpressOwnership.receipt(hub_id: @hub.id, site_url: site_url, api_base: api_base)
        end

        source = Source.where(hub: attrs["hub"], name: attrs["name"]).first_or_initialize(attrs)
        if source.new_record? && @canceled_days_ago
          # Fetched now, while the hub pays: created inactive, so no background job races the cancellation, and dated
          # from the conversion, which the audit log records
          source.active = false
          source.created_at = @hub.created_at + Hub.trial_length
          source.save!
          source.update_columns(active: true)
          ingest(source)
        else
          source.save!
        end
        if deleted_documents.present?
          deleted_documents.each do |external_id|
            DeletedDocument.where(source: source, external_id: external_id).first_or_create!
          end
        end
        source
      end
    end

    def create_notebooks
      @notebooks = @data["notebooks"].map do |attrs|
        attrs["hub"] = @hub
        attrs["user"] = @users.find { |user| user.email == attrs["user"] }
        days_ago = attrs.delete("days_ago")
        next if attrs["user"].confirmed_at.nil?

        notebook = Notebook.where(name: attrs["name"], user: attrs["user"], hub: attrs["hub"]).first_or_initialize(attrs)
        # Set before the first save: the editor is recorded when the summary changes, and a published summary can't change later
        notebook.summary_updater = attrs["user"] if notebook.summary.present?
        notebook.save!
        if days_ago
          at = days_ago.to_i.days.ago
          notebook.update_columns(created_at: at, updated_at: at, published_at: notebook.published_at && at)
        end
        notebook
      end
    end

    def create_notes
      @notes = @data["notes"].map do |attrs|
        attrs["user"] = @users.find { |user| user.email == attrs["user"] }
        attrs["notebook"] = @notebooks.find { |notebook| notebook.name == attrs["notebook"] && notebook.user == attrs["user"] }
        days_ago = attrs.delete("days_ago")
        next if attrs["notebook"].nil?

        note = attrs["notebook"].notes.where(title: attrs["title"], user: attrs["user"]).first_or_create!(attrs)
        if days_ago
          at = days_ago.to_i.days.ago
          note.update_columns(created_at: at, updated_at: at)
          note.notebook_item&.update_columns(created_at: at, updated_at: at)
        end
        note
      end
    end

    def first_conversation(participant_identifier)
      participant = @users.find { |user| user.email == participant_identifier }
      Conversation.find_by(hub: @hub, participant: participant, title: I18n.t(:default_conversation_title))
    end

    def add_to_notebook(message, notebook_name, participant_identifier)
      participant = @users.find { |user| user.email == participant_identifier }
      notebook = @notebooks.find { |notebook| notebook.name == notebook_name && notebook.user == participant }

      notebook.messages << message unless notebook.nil? || notebook.messages.exists?(id: message.id)
    end

    def create_internal_messages
      @messages = @data["messages_internal"].map do |attrs|
        participant = attrs.delete("conversation_participant")
        notebook = attrs.delete("notebook_name")
        conversation = first_conversation(participant)
        next if conversation.nil?

        message = if attrs["answer"]
          create_answered_message(attrs, conversation)
        else
          Message
            .where(body: attrs["body"], conversation: conversation)
            .first_or_create!(body: attrs["body"], conversation: conversation, direction: "incoming")
        end

        add_to_notebook(message, notebook, participant)
      end
    end

    # Written without callbacks, like the conversation snapshot, so no welcome, answer or timeout job runs (and fails
    # once a trial has expired). The exchange is re-dated on every run, to keep it inside the trial.
    def create_answered_message(attrs, conversation)
      asked_at = attrs["days_ago"].to_i.days.ago
      times = {question: asked_at, welcome: asked_at + 2.seconds, answer: asked_at + 20.seconds}
      question = conversation.messages.incoming.find_by(body: attrs["body"])
      question ||= insert_exchange(attrs, conversation)

      welcome = conversation.messages.bot_welcome_message.where("id > ?", question.id).first
      {question: question, welcome: welcome, answer: question.reply}.each do |step, message|
        message&.update_columns(created_at: times[step], updated_at: times[step])
      end
      conversation.update_columns(created_at: asked_at, updated_at: times[:answer])
      question
    end

    def insert_exchange(attrs, conversation)
      documents = Document.where(source: @hub.sources, title: attrs["sources"].to_a).to_a
      row = {conversation_id: conversation.id, status: Message.statuses[:sent]}
      question_id = Message.insert!(row.merge(body: attrs["body"], direction: Message.directions[:incoming], state: Message.states[:user_message]), returning: :id).rows.first.first
      if @welcome_message
        body = [@welcome_message, I18n.t(:first_message_ai_disclaimer)].join("\n\n")
        Message.insert!(row.merge(body: body, direction: Message.directions[:outgoing], state: Message.states[:bot_welcome_message]))
      end
      answer_id = Message.insert!(row.merge(
        body: attrs["answer"], direction: Message.directions[:outgoing], state: Message.states[:bot_message], answered: true,
        reply_to_id: question_id, metadata: {language: "en", document_ids_cited: documents.map(&:id), document_ids_used: documents.map(&:id)}
      ), returning: :id).rows.first.first
      if documents.any?
        MessageDataSourceItem.insert_all!(documents.map { |document| {message_id: answer_id, item_type: "Document", item_id: document.id, item_title: document.title} })
      end
      Conversation.reset_counters(conversation.id, :messages)
      Message.find(question_id)
    end

    # Inserted without callbacks, which would register webhooks, provision numbers or link accounts with the fake
    # credentials; insert_all! still encrypts them
    def create_messaging_integrations
      rows = @data["messaging_integrations"].reject { |attrs| @hub.messaging_integrations.exists?(type: attrs["type"]) }.map do |attrs|
        {settings: {}}.merge(attrs.symbolize_keys).merge(hub_id: @hub.id)
      end
      MessagingIntegration.insert_all!(rows) if rows.any?
    end

    # Links are only in the emails (see mailcatcher); seeded emails are skipped since re-inviting a member fails.
    def create_invitations
      @data["invitations"].each do |attrs|
        next if @hub.hub_invitations.exists?(email: attrs["email"])
        next if @hub.hub_memberships.approved.joins(:user).exists?(users: {email: attrs["email"]})

        invited_by = @users.find { |user| user.email == attrs["invited_by"] }
        invitation = @hub.hub_invitations.invite!(email: attrs["email"], role: attrs["role"], invited_by: invited_by)
        invitation.update_columns(expires_at: 1.day.ago) if attrs["expired"]
      end
    end

    def create_live_lookups
      @data["live_lookups"].each do |attrs|
        @hub.live_lookups.create!(attrs) unless @hub.live_lookups.exists?(name: attrs["name"])
      end
    end

    def populate_demo_hub
      preload_document if @preload_inline
      create_external_users if data.key?("external_users")
      create_sources if data.key?("sources")
      create_notebooks if data.key?("notebooks")
      create_notes if data.key?("notes")
      create_internal_messages if data.key?("messages_internal")
      create_messaging_integrations if data.key?("messaging_integrations")
      create_invitations if data.key?("invitations")
      create_live_lookups if data.key?("live_lookups")
      expire_trial if @trial_ended_days_ago
      cancel_plan if @canceled_days_ago
      delete_hub if @deleted
    end
  end

  # Each YAML file in a hub's directory is one entity, named by its file; DemoHub skips the ones a hub lacks.
  def load_data(dir)
    Dir[Rails.root.join("db/seeds/data", dir, "*.yml")].to_h do |path|
      [File.basename(path, ".yml"), YAML.load_file(path)]
    end
  end

  def seed_hub(data)
    name = data["hub"]["name"]
    deleted = data["hub"]["deleted"]
    # Its logins are listed under the other hubs its surviving members belong to
    return {"name" => "#{name} (deleted)", "users" => []} if deleted && deleted_before?(name)

    DemoHub.new(data).populate_demo_hub
    {"name" => deleted ? "#{name} (deleted)" : name, "users" => deleted ? [] : data["users"]}
  end

  # A hub left from a run that stopped before deleting it is seeded and deleted again
  def deleted_before?(name)
    return false if Hub.exists?(name: name)

    ActiveRecord::Base.connection.select_value(
      ActiveRecord::Base.sanitize_sql(["SELECT 1 FROM audit.hubs_log WHERE operation = 'DELETE' AND old_data->>'name' = ? LIMIT 1", name])
    ).present?
  end

  def orphan_user
    # User without hub (for Hub Welcome Onboarding test)
    User.find_or_create_by!(email: "nohub@example.org") do |user|
      user.password = "xyz123@@"
      user.password_confirmation = "xyz123@@"
      user.name = ""
      user.confirmed_at = Time.current
    end
    {"name" => "Orphan user", "users" => [{"email" => "nohub@example.org", "password" => "xyz123@@"}]}
  end

  # Every directory with a hub.yml is a hub; the public export ships only some of them. Deleted hubs go last, so a
  # member who also belongs to another hub is still in it when the deletion removes members left with none.
  def available_hubs
    hubs = Dir[Rails.root.join("db/seeds/data/*/hub.yml")].sort.map { |path| load_data(File.basename(File.dirname(path))) }
    deleted, kept = hubs.partition { |data| data["hub"]["deleted"] }
    (kept + deleted).map { |data| seed_hub(data) }
  end

  def run
    [*available_hubs, orphan_user].each do |hub|
      puts "#" * 50
      puts hub["name"]
      hub["users"].each { |user| puts "email: #{user["email"]}, password: #{user["password"]}" }
    end
    puts "*" * 50
    puts "*" * 50
    puts "To populate the hubs, run: bundle exec rake populate_hubs"
    puts "*" * 50
    puts "*" * 50
    nil
  end
end

Seeds.run
