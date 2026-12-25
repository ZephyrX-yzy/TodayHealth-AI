ALTER TABLE auth ADD COLUMN permissions TEXT;
ALTER TABLE auth ADD COLUMN issued INTEGER;
ALTER TABLE log ADD COLUMN metrics TEXT;
CREATE TABLE pairing (digest TEXT PRIMARY KEY,owner TEXT NOT NULL,kind TEXT NOT NULL,expiry INTEGER NOT NULL,permissions TEXT, UNIQUE(owner,kind));
CREATE INDEX pairing_expiry ON pairing(expiry);
