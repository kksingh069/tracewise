-- Alerts can also go to the project owner's email. On by default; the owner can turn it off.
ALTER TABLE projects ADD COLUMN alert_email boolean NOT NULL DEFAULT true;
