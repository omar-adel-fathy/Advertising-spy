-- Auto-approval: scraped creatives no longer wait in a manual review queue.
-- Release everything that was still parked as 'pending' (rejected/featured stay as decided).
UPDATE listings SET status = 'approved', decided_at = datetime('now') WHERE status = 'pending';
