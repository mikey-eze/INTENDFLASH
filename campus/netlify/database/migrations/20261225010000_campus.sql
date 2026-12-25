-- A single section is the unit of concurrency for the pilot. No seed accounts.
CREATE TABLE intendflash_campus (
  id smallint PRIMARY KEY CHECK (id=1),
  revision integer NOT NULL CHECK (revision > 0),
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object')
);
REVOKE ALL ON intendflash_campus FROM PUBLIC;
-- Views are for the database owner. Keep credentials out of reports.
CREATE VIEW intendflash_members AS
  SELECT key AS member_id, value - 'accessHash' AS details
  FROM intendflash_campus, jsonb_each(body->'users');
CREATE VIEW intendflash_events AS
  SELECT key AS event_id, value - 'roster' AS details
  FROM intendflash_campus, jsonb_each(body->'events');
CREATE VIEW intendflash_registrations AS
  SELECT ev.key AS event_id, person.key AS member_id, person.value AS details
  FROM intendflash_campus, jsonb_each(body->'events') ev, jsonb_each(ev.value->'roster') person;
CREATE VIEW intendflash_notifications AS
  SELECT value AS details FROM intendflash_campus, jsonb_array_elements(body->'messages');
CREATE VIEW intendflash_activity AS
  SELECT value AS details FROM intendflash_campus, jsonb_array_elements(body->'log');
