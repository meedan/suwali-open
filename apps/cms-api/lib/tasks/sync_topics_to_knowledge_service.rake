namespace :topics do
  # RAILS_ENV=production bundle exec rake topics:sync_to_knowledge_service apply=true
  desc "Syncs the topics of data source items to the Knowledge Service; dry run unless apply=true"
  task sync_to_knowledge_service: :environment do
    def log(message)
      puts message
      LogService.log(:info, "Rake Task: Sync topics to Knowledge Service", message)
    end

    scopes = {
      "Document" => Document.where(active: true, sync_status: :complete).tagged,
      "Notebook" => Notebook.where(active: true, published: true, sync_status: :complete).tagged,
      "Contribution" => Contribution.where(active: true, sync_status: :complete).tagged
    }

    interval = Float(ENV.fetch("interval", "0.5"))
    abort "interval must be a positive number of seconds" unless interval.positive?
    total = scopes.sum do |class_name, scope|
      count = scope.count
      log "#{class_name}: #{count} item(s) with topics to sync"
      count
    end
    log "Total: #{total}, one sync every #{interval}s, about #{(total * interval / 60).ceil} minute(s)"

    unless ENV["apply"] == "true"
      log "Dry run only - nothing enqueued. Re-run with apply=true to sync."
      next
    end

    enqueued = 0
    scopes.each do |class_name, scope|
      scope.find_each do |item|
        enqueued += 1
        KnowledgeServiceWorker.perform_in(enqueued * interval, "sync_topics", "#{class_name}/#{item.id}")
      end
    end
    log "Enqueued #{enqueued} topics sync(s), one every #{interval}s"
  end
end
