def onShutdown():
	# The rows in progress get what was counted since the last minute.
	launchpad.oee.recordProgress()
