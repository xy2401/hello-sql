CREATE DATABASE course_iot;
USE course_iot;

CREATE TABLE readings (
  time TIMESTAMP TIME,
  sensor_id STRING TAG,
  room_name STRING ATTRIBUTE,
  temperature DOUBLE FIELD,
  humidity DOUBLE FIELD
);

INSERT INTO readings (sensor_id, room_name, time, temperature, humidity) VALUES
  ('s1', 'east', '2026-03-01 08:00:00', 20.0, 60.0),
  ('s1', 'east', '2026-03-01 08:30:00', 24.0, 58.0),
  ('s2', 'west', '2026-03-01 08:00:00', 26.0, 51.0);

SELECT sensor_id, COUNT(*) AS sample_count,
       COUNT(temperature) AS valid_count,
       AVG(temperature) AS mean_temp
FROM readings
WHERE time >= 2026-03-01 08:00:00
  AND time <  2026-03-01 09:00:00
GROUP BY sensor_id
ORDER BY sensor_id;

INSERT INTO readings (sensor_id, time, temperature)
VALUES ('s1', '2026-03-01 08:30:00', 22.0);

SELECT time, temperature, humidity
FROM readings
WHERE sensor_id = 's1'
ORDER BY time;
