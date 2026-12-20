CREATE DATABASE '/tmp/dispatch.fdb';
CREATE TABLE dispatch_ticket (
  ticket_id INTEGER PRIMARY KEY,
  warehouse_id INTEGER NOT NULL,
  state_code VARCHAR(8) NOT NULL CHECK (state_code IN ('OPEN', 'SENT')),
  units INTEGER NOT NULL CHECK (units > 0)
);
COMMIT;

INSERT INTO dispatch_ticket VALUES (101, 1, 'OPEN', 3);
INSERT INTO dispatch_ticket VALUES (102, 1, 'OPEN', 5);
INSERT INTO dispatch_ticket VALUES (103, 2, 'OPEN', 4);
INSERT INTO dispatch_ticket VALUES (104, 1, 'SENT', 1);
UPDATE OR INSERT INTO dispatch_ticket
  (ticket_id, warehouse_id, state_code, units)
VALUES (102, 1, 'SENT', 5)
MATCHING (ticket_id);
COMMIT;

SELECT warehouse_id, COUNT(*) AS tickets, SUM(units) AS remaining
FROM dispatch_ticket
WHERE state_code = 'OPEN'
GROUP BY warehouse_id
ORDER BY warehouse_id;

CREATE INDEX ix_dispatch_open
ON dispatch_ticket (warehouse_id, ticket_id)
WHERE state_code = 'OPEN';
COMMIT;

SET PLAN ON;
SELECT ticket_id, units FROM dispatch_ticket
WHERE state_code = 'OPEN' AND warehouse_id = 1
ORDER BY ticket_id;
SET PLAN OFF;
ROLLBACK;
QUIT;
