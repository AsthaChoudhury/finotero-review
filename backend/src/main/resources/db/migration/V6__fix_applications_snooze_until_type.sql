-- V2 declared applications.snooze_until as TIMESTAMPTZ, but the Application
-- entity has always mapped it as a LocalDate — align the column with the
-- type Hibernate actually validates against.
ALTER TABLE applications
    ALTER COLUMN snooze_until TYPE DATE USING (snooze_until AT TIME ZONE 'UTC')::date;
