BEGIN;
CREATE TABLE image_cleanup (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 original TEXT NOT NULL,
 thumbnail TEXT NOT NULL,
 due TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX image_cleanup_due_idx ON image_cleanup(due);
CREATE INDEX designs_recent_idx ON designs ("designerId","createdAt" DESC,id DESC);
COMMIT;
