-- Feed listings keep the playable creative: video URL, every carousel card,
-- avatar, CTA, landing link, running days. Before this the feed only had the
-- thumbnail, so video ads rendered as a still frame.
ALTER TABLE listings ADD COLUMN extra TEXT NOT NULL DEFAULT '{}';
