def handleScheduleEvent():
	# Every minute: intervals the gateway was off for, or whose anchor is provably wrong, are started again; then the rows of
	# the hour and shift in progress get what has been counted so far, which is what a stopped gateway leaves in them.
	logger = system.util.getLogger("launchpad.oee.selfHeal")
	launchpad.oee.healAnchors(logger)
	launchpad.oee.recordProgress()
