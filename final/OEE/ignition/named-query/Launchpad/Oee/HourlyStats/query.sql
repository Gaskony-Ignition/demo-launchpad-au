SELECT 
line_name
,hour_timestamp as time_stamp
,hour_oee_a as oee_a
,hour_oee_p as oee_p
,hour_oee_q as oee_q
,hour_oee_u as oee_u
,hour_oee as oee
,CAST(target_rate AS REAL) as target_rate
,CAST(target_production_count AS REAL) as target_production_count
,CAST(hour_production_count AS REAL) as production_count
,CAST(hour_reject_count AS REAL) as reject_count
,CAST(hour_seconds_elapsed AS REAL) as seconds_elapsed
,CAST(hour_seconds_running AS REAL) as seconds_running
,CAST(hour_down_seconds AS REAL) as down_seconds
,CAST(hour_idle_seconds AS REAL) as idle_seconds
,hour_seconds_elapsed/60.0 as minutes_elapsed
,hour_seconds_running/60.0 as minutes_running
,hour_down_seconds/60.0  as down_minutes
,hour_idle_seconds/60.0  as idle_minutes
,day_timestamp
FROM 
ex_launchpad_oee_hour
WHERE (line_name = :line_name or :line_name = '')
AND hour_timestamp BETWEEN :start_time and :stop_time
AND tag_folder = :tag_folder
ORDER BY hour_timestamp

