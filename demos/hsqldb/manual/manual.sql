CREATE MEMORY TABLE parcel (
  parcel_id VARCHAR(8) PRIMARY KEY,
  route_code VARCHAR(8) NOT NULL,
  stop_no INTEGER NOT NULL CHECK (stop_no > 0),
  delivered BOOLEAN NOT NULL
);
INSERT INTO parcel VALUES
  ('P12', 'E', 2, FALSE),
  ('P11', 'E', 1, FALSE),
  ('P13', 'E', 2, FALSE),
  ('P14', 'W', 1, FALSE);
UPDATE parcel SET delivered = TRUE WHERE parcel_id = 'P12';
COMMIT;

SELECT route_code, COUNT(*) AS pending,
       LISTAGG(parcel_id, ',') WITHIN GROUP
         (ORDER BY stop_no, parcel_id) AS manifest
FROM parcel
WHERE delivered = FALSE
GROUP BY route_code
ORDER BY route_code;

SELECT parcel_id, stop_no FROM parcel
WHERE route_code = 'E' AND delivered = FALSE
ORDER BY stop_no, parcel_id
FETCH FIRST 1 ROW ONLY;

CREATE INDEX parcel_dispatch
ON parcel (route_code, delivered, stop_no, parcel_id);
EXPLAIN PLAN FOR
SELECT parcel_id, stop_no FROM parcel
WHERE route_code = 'E' AND delivered = FALSE
ORDER BY stop_no, parcel_id;
