require_relative "../../unit_spec_helper"
require "yaml"

# A hub is only data, so a broken reference is caught here or not at all: the seeder skips a record it can't
# match and crashes on a notebook whose user is missing.
RSpec.describe "Seeded hub data" do
  hub_dirs = Dir[File.expand_path("../../../db/seeds/data/*/hub.yml", __dir__)].map { |path| File.dirname(path) }

  def entity(dir, name)
    path = File.join(dir, "#{name}.yml")
    File.exist?(path) ? YAML.load_file(path) : []
  end

  hub_dirs.each do |dir|
    hub = File.basename(dir)

    describe hub do
      let(:users) { entity(dir, "users") }
      let(:emails) { users.map { |user| user["email"] } }
      let(:confirmed_emails) { users.reject { |user| user["not_confirmed"] }.map { |user| user["email"] } }
      let(:notebooks) { entity(dir, "notebooks") }

      def notebook?(name, user)
        notebooks.any? { |notebook| notebook["name"] == name && notebook["user"] == user }
      end

      it "has an organization and users" do
        expect(File).to exist(File.join(dir, "organization.yml"))
        expect(users).not_to be_empty
      end

      # Notebooks of unconfirmed users are skipped
      it "gives each notebook a confirmed user" do
        expect(notebooks.map { |notebook| notebook["user"] } - confirmed_emails).to be_empty
      end

      it "puts each note in a notebook of its own user" do
        orphans = entity(dir, "notes").reject { |note| notebook?(note["notebook"], note["user"]) }
        expect(orphans.map { |note| note["title"] }).to be_empty
      end

      it "sends each internal message from a member, into one of their notebooks" do
        orphans = entity(dir, "messages_internal").reject do |message|
          participant = message["conversation_participant"]
          emails.include?(participant) && (message["notebook_name"].nil? || notebook?(message["notebook_name"], participant))
        end
        expect(orphans.map { |message| message["body"] }).to be_empty
      end

      # Nothing can be created after a trial ends, so a record dated later never happened; a canceled hub's content
      # dates from its paid months
      it "dates answered messages, notebooks and notes while the hub could still create content" do
        hub_attrs = YAML.load_file(File.join(dir, "hub.yml"))
        ended_days_ago = hub_attrs["trial_ended_days_ago"] || hub_attrs["canceled_days_ago"] || 0
        created_days_ago = hub_attrs["created_days_ago"] || Float::INFINITY
        dated = %w[messages_internal notebooks notes].flat_map { |name| entity(dir, name) }
          .select { |record| record["answer"] || record.key?("days_ago") }
        outside = dated.reject { |record| record["days_ago"].to_i > ended_days_ago && record["days_ago"].to_i < created_days_ago }
        expect(outside.map { |record| record["body"] || record["name"] || record["title"] }).to be_empty
      end

      it "has each invitation sent by a member" do
        expect(entity(dir, "invitations").map { |invitation| invitation["invited_by"] } - emails).to be_empty
      end
    end
  end
end
