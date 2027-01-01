SELECT rate_name, uom, CAST(target_rate AS REAL) AS target_rate, "interval" FROM  ex_launchpad_oee_rate
WHERE rate_name = :rate_name	
