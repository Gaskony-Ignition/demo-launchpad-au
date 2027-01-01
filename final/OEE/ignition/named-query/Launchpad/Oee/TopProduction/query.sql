SELECT hour_timestamp, CAST(hour_production_count AS REAL) AS hour_production_count, CAST(target_rate AS REAL)*60 as "target_hour" FROM ex_launchpad_oee_hour
 
WHERE line_name = :lineName and hour_timestamp BETWEEN :startTime and :endTime order by (target_rate*60.0 - hour_production_count)/(target_rate*60.0) ASC