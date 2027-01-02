def handleScheduleEvent():
	# Every minute: what the gateway was off for, or is provably wrong, is put right; then the rows of the hour and shift in
	# progress get what has been counted so far, which is what a stopped gateway leaves in them.
	launchpad.oee.everyMinute(system.util.getLogger("launchpad.oee.selfHeal"))
