-- Carry the old "applied" checkbox into the new status, and start every row's status clock at creation.
UPDATE `application` SET `status` = CASE WHEN `applied` = 1 THEN 'applied' ELSE 'ready' END, `status_at` = `created_at`;
