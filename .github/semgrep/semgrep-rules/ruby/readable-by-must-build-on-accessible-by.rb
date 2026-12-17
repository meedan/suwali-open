class Conversation < ApplicationRecord
  # ok: readable-by-must-build-on-accessible-by
  scope :readable_by, ->(user) { accessible_by(user).listed_for(user) }
end

class Notebook < ApplicationRecord
  # ok: readable-by-must-build-on-accessible-by
  scope :readable_by, ->(user) { user.is_admin ? all : where(user:).or(published_for(user)).accessible_by(user) }
end

class Message < ApplicationRecord
  # ok: readable-by-must-build-on-accessible-by
  scope :readable_by, ->(user) { where(conversation: Conversation.readable_by(user)) }
end

class NotebookItem < ApplicationRecord
  # ok: readable-by-must-build-on-accessible-by
  scope :readable_by, ->(user) {
    readable_notebooks = Notebook.readable_by(user)
    where(notebook: readable_notebooks)
  }
end

class Report < ApplicationRecord
  # ok: readable-by-must-build-on-accessible-by
  def self.readable_by(user)
    accessible_by(user).where(user:)
  end
end

class Topic < ApplicationRecord
  # ruleid: readable-by-must-build-on-accessible-by
  scope :readable_by, ->(user) { where(user:) }
end

class Source < ApplicationRecord
  # ruleid: readable-by-must-build-on-accessible-by
  scope :readable_by, ->(user) {
    where(published: true)
  }
end

class Subscription < ApplicationRecord
  # ruleid: readable-by-must-build-on-accessible-by
  def self.readable_by(user)
    where(user:)
  end
end

class Contribution < ApplicationRecord
  # ok: readable-by-must-build-on-accessible-by
  scope :visible_to, ->(user) { where(user:) }
end
