-- 시각(*_at)은 UTC 기준 유닉스 초, 날짜(*_on)는 한국 시간 기준 YYYY-MM-DD

CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  author_id TEXT, -- NULL 이면 운영자 메시지
  request_id TEXT,
  content TEXT NOT NULL CHECK (
    length(trim(content)) > 0
    AND length(content) <= 100
    AND instr(content, char(10)) = 0
    AND instr(content, char(13)) = 0
  ),
  hidden_at INTEGER,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK (author_id IS NULL OR request_id IS NOT NULL),
  UNIQUE (author_id, request_id)
);

CREATE INDEX messages_author_id_created_at ON messages (author_id, created_at);

CREATE TABLE deliveries (
  receiver_id TEXT NOT NULL,
  message_id INTEGER NOT NULL REFERENCES messages (id),
  delivered_on TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (receiver_id, message_id)
);

CREATE TABLE message_reports (
  message_id INTEGER NOT NULL,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('offensive', 'spam', 'privacy', 'concern', 'other')),
  reason_detail TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (message_id, reporter_id),
  FOREIGN KEY (reporter_id, message_id) REFERENCES deliveries (receiver_id, message_id)
);
