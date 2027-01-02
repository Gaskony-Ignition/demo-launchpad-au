"""OEE project library: demo tag setup, shift and hour records, history seeding and repair."""

from java.lang import System, Thread
from java.lang.management import ManagementFactory
from java.util.concurrent.locks import ReentrantLock

DATABASE_NAME = "OEE"

def db():
	"""Return the database connection name; the launchpad.database global overrides the default."""
	return system.util.getGlobals().get("launchpad.database") or DATABASE_NAME

BASE_TAG_FOLDER = "[Launchpad]OEE/Demo"


# Column order must match the order `params` is appended in; do not sort.

HOUR_START_COLUMNS = [
	"utc_timestamp", "stat_timestamp", "shift", "line_name", "tag_folder",
	"day_timestamp", "hour_timestamp", "hour_of_day", "hour_seconds_elapsed",
	"hour_seconds_running", "hour_down_seconds", "hour_idle_seconds",
	"start_production_count", "raw_production_count", "hour_production_count",
	"start_reject_count", "raw_reject_count", "hour_reject_count",
	"outfeed_factor", "reject_factor", "target_rate", "rate_name",
	"hour_oee_a", "hour_oee_p", "hour_oee_q", "hour_oee", "hour_rates",
	"hour_timestamps",
]

HOUR_END_COLUMNS = [
	"utc_timestamp", "stat_timestamp", "raw_production_count",
	"raw_reject_count", "hour_oee", "hour_oee_a", "hour_oee_p", "hour_oee_q",
	"hour_oee_u", "hour_production_count", "target_production_count",
	"hour_reject_count", "hour_seconds_running", "hour_seconds_elapsed",
	"hour_down_seconds", "hour_idle_seconds",
]

SHIFT_START_COLUMNS = [
	"utc_timestamp", "stat_timestamp", "shift", "line_name", "tag_folder",
	"shift_start", "shift_end", "shift_seconds_elapsed",
	"shift_running_seconds", "shift_idle_seconds", "shift_down_seconds",
	"start_production_count", "raw_production_count", "shift_production_count",
	"start_reject_count", "raw_reject_count", "shift_reject_count",
	"outfeed_factor", "reject_factor", "target_rate", "rate_name",
	"shift_oee_a", "shift_oee_p", "shift_oee_q", "shift_oee", "shift_rates",
	"shift_timestamps",
]

SHIFT_PROGRESS_COLUMNS = [
	"utc_timestamp", "stat_timestamp", "raw_production_count",
	"raw_reject_count", "shift_oee", "shift_oee_a", "shift_oee_p",
	"shift_oee_q", "shift_oee_u", "shift_production_count",
	"target_production_count", "shift_reject_count", "shift_running_seconds",
	"shift_seconds_elapsed", "shift_down_seconds", "shift_idle_seconds",
]

SHIFT_HISTORY_COLUMNS = [
	"utc_timestamp", "stat_timestamp", "shift", "line_name", "tag_folder",
	"shift_start", "shift_end", "shift_seconds_elapsed",
	"shift_running_seconds", "shift_down_seconds", "shift_idle_seconds",
	"start_production_count", "raw_production_count", "shift_production_count",
	"target_production_count", "start_reject_count", "raw_reject_count",
	"shift_reject_count", "outfeed_factor", "reject_factor", "target_rate",
	"rate_name", "shift_oee_a", "shift_oee_p", "shift_oee_q", "shift_oee",
	"shift_rates", "shift_timestamps",
]

HOUR_HISTORY_COLUMNS = [
	"utc_timestamp", "stat_timestamp", "shift", "day_timestamp",
	"hour_timestamp", "hour_of_day", "line_name", "tag_folder",
	"hour_seconds_elapsed", "hour_seconds_running", "hour_down_seconds",
	"hour_idle_seconds", "start_production_count", "raw_production_count",
	"hour_production_count", "target_production_count", "start_reject_count",
	"raw_reject_count", "hour_reject_count", "outfeed_factor", "reject_factor",
	"target_rate", "rate_name", "hour_oee_a", "hour_oee_p", "hour_oee_q",
	"hour_oee_u", "hour_oee", "hour_rates", "hour_timestamps",
]


def ntz(value):
	"""Return 0 for None, otherwise the value."""
	if value == None:
		return 0
	else:
		return value

def getTargetRateDataset(targetRateName,targetRate):
	"""Return a one-row target rate history dataset with zeroed seconds."""
	targetRateHeaders = ["RateName","RateValue", "SecondsElapsed", "SecondsRunning",  "SecondsFaulted", "SecondsIdle" ]
	targetRateHistory = system.dataset.toDataSet(targetRateHeaders, [[targetRateName,targetRate, 0,0,0,0 ]])
	return targetRateHistory

def getTargetProductionCount(targetRateHistory):
	"""Return target production: running minutes times rate, summed over the history rows."""
	targetProductionCount = 0
	for row in range(targetRateHistory.rowCount):

		targetProductionCount+= (targetRateHistory.getValueAt(row,"SecondsRunning")/60.0)  * targetRateHistory.getValueAt(row,"RateValue")

	return targetProductionCount
	
def getLineNames(lineFolderPath):
	"""Return the names of the OEE/LineConfig UDT instances in the folder."""
	results = system.tag.browse(lineFolderPath, {"typeId":"OEE/LineConfig", "tagType":"UdtInstance"})
	lines = []
	for result in results.getResults():
		lines.append(result["name"])
	return lines

def purgeHistory():
	"""Delete shift and hour rows older than 335 days."""
	purgeDate = system.date.addDays(system.date.now(), -335) 
	launchpad.store.deleteOlderThan(launchpad.store.SHIFT, "shift_start",
	                                purgeDate)
	launchpad.store.deleteOlderThan(launchpad.store.HOUR, "hour_timestamp",
	                                purgeDate)


def resetDemoTags():
	"""Reset config, state, run and down seconds and the rate history on demo lines 1 to 7."""
	for i in range(1,8): 
		linePath = "[Launchpad]OEE/Demo/Line %s" %(i)

		tagWritePaths = ["%s/Config/OutfeedFactor" %(linePath)]
		tagWritePaths.append("%s/Config/RateName" %(linePath))
		tagWritePaths.append("%s/Config/RateTime" %(linePath))
		tagWritePaths.append("%s/Config/RejectFactor" %(linePath))
		tagWritePaths.append("%s/Config/TargetRate" %(linePath))
		# Plc counters are free-running simulator tags; zeroing them races initDemoTags.

		tagWriteValues = [1,"Default", "minute", 1, 15 ]
		
		tagWritePaths.append("%s/Plc/State"%(linePath))
		tagWriteValues.append(1)

		# Production is Plc/Outfeed - StartCounter, so "zero" means the counter's current value.
		plcNow = system.tag.readBlocking(["%s/Plc/Outfeed"%(linePath),
		                                  "%s/Plc/Reject"%(linePath)])
		outfeedNow = plcNow[0].value or 0
		rejectNow = plcNow[1].value or 0

		tagWritePaths.append("%s/DayOee/StartCounter"%(linePath))
		tagWritePaths.append("%s/ShiftOee/StartCounter"%(linePath))
		tagWritePaths.append("%s/HourOee/StartCounter"%(linePath))
		
		tagWritePaths.append("%s/DayOee/StartReject"%(linePath))
		tagWritePaths.append("%s/ShiftOee/StartReject"%(linePath))
		tagWritePaths.append("%s/HourOee/StartReject"%(linePath))
		
		tagWritePaths.append("%s/DayOee/RunSeconds"%(linePath))
		tagWritePaths.append("%s/ShiftOee/RunSeconds"%(linePath))
		tagWritePaths.append("%s/HourOee/RunSeconds"%(linePath))
		
		tagWritePaths.append("%s/DayOee/DownSeconds"%(linePath))
		tagWritePaths.append("%s/ShiftOee/DownSeconds"%(linePath))
		tagWritePaths.append("%s/HourOee/DownSeconds"%(linePath))
		
		tagWriteValues.append(outfeedNow)
		tagWriteValues.append(outfeedNow)
		tagWriteValues.append(outfeedNow)
		tagWriteValues.append(rejectNow)
		tagWriteValues.append(rejectNow)
		tagWriteValues.append(rejectNow)

		tagWriteValues.append(0)
		tagWriteValues.append(0)
		tagWriteValues.append(0)
		
		tagWriteValues.append(0)
		tagWriteValues.append(0)
		tagWriteValues.append(0)
		
		targetRateHistory = launchpad.oee.getTargetRateDataset("Default", 15.0)
		tagWritePaths.append("%s/DayOee/TargetRateHistory" %(linePath))
		tagWritePaths.append("%s/ShiftOee/TargetRateHistory" %(linePath))
		tagWritePaths.append("%s/HourOee/TargetRateHistory" %(linePath))
		tagWriteValues.extend([targetRateHistory, targetRateHistory, targetRateHistory])

		
		system.tag.writeBlocking(tagWritePaths, tagWriteValues)
		
def initDemoTags():
	"""Set demo lines 1 to 7 to a running state with day, shift and hour counters anchored to the live Plc counters."""
	import math
	for i in range(1,8): 
		linePath = "[Launchpad]OEE/Demo/Line %s" %(i)

		tagWritePaths = ["%s/Config/OutfeedFactor" %(linePath)]
		tagWritePaths.append("%s/Config/RateName" %(linePath))
		tagWritePaths.append("%s/Config/RateTime" %(linePath))
		tagWritePaths.append("%s/Config/RejectFactor" %(linePath))
		tagWritePaths.append("%s/Config/TargetRate" %(linePath))

		tagWriteValues = [1,"Default", "minute", 1, 15 ]
		
		tagWritePaths.append("%s/Plc/State"%(linePath))
		tagWriteValues.append(1)
		tagReadPaths = ["%s/Schedule/CurrentShift"%(linePath)]
		tagReadPaths.append("%s/Schedule/CurrentShiftStartTime"%(linePath))
		tagReadPaths.append("%s/Config/TargetRate"%(linePath))
		# The Plc counters are not zero here; every Start* counter is an offset from them.
		tagReadPaths.append("%s/Plc/Outfeed"%(linePath))
		tagReadPaths.append("%s/Plc/Reject"%(linePath))
		tagReadValues = system.tag.readBlocking(tagReadPaths)
		currentShift =  tagReadValues[0].value
		shiftStartTime =  tagReadValues[1].value
		# Freshly installed tags read None until the write below lands; fall back to the value written.
		targetRate = tagReadValues[2].value
		if targetRate is None:
			targetRate = 15
		if currentShift is None:
			currentShift = 0
		outfeedNow = tagReadValues[3].value or 0
		rejectNow = tagReadValues[4].value or 0

		tagWritePaths.append("%s/ShiftOee/StartTime"%(linePath))
		tagWriteValues.append(None)
		tagWritePaths.append("%s/ShiftOee/CurrentShift"%(linePath))
		tagWriteValues.append(0)
		system.tag.writeBlocking(tagWritePaths, tagWriteValues)
		now = system.date.now()
		dayStartTime = system.date.setTime(now, 0, 0, 0) 
		hourStartTime = system.date.setTime(now, system.date.getHour24(now), 0, 0) 
		tagWritePaths.append("%s/DayOee/StartTime"%(linePath))
		tagWriteValues.append(dayStartTime)
		tagWritePaths.append("%s/HourOee/StartTime"%(linePath))
		tagWriteValues.append(hourStartTime)
		dayRunTime = math.floor(system.date.secondsBetween(dayStartTime,now)*.95)
		if currentShift:
			shiftRunTime = system.date.secondsBetween(shiftStartTime,now)
		else:
			shiftRunTime = 0
		hourRunTime = math.floor(system.date.secondsBetween(hourStartTime,now)*.95)
	
		dayDownTime = math.floor(dayRunTime*.05)
		if currentShift:
			shiftDownTime = 0
		else:	
			shiftDownTime = 0
		hourDownTime = math.floor(hourRunTime*.05)

		tagWritePaths.append("%s/DayOee/RunSeconds"%(linePath))
		tagWritePaths.append("%s/ShiftOee/RunSeconds"%(linePath))
		tagWritePaths.append("%s/HourOee/RunSeconds"%(linePath))
		tagWriteValues.extend([dayRunTime, 0, hourRunTime])
		tagWritePaths.append("%s/DayOee/DownSeconds"%(linePath))
		tagWritePaths.append("%s/ShiftOee/DownSeconds"%(linePath))
		tagWritePaths.append("%s/HourOee/DownSeconds"%(linePath))
		tagWriteValues.extend([dayDownTime, hourRunTime, hourDownTime])

		# ProductionCount is Plc/Outfeed - StartCounter, so anchor at the current counter, not zero.
		tagWritePaths.append("%s/DayOee/StartCounter"%(linePath))
		tagWritePaths.append("%s/ShiftOee/StartCounter"%(linePath))
		tagWritePaths.append("%s/HourOee/StartCounter"%(linePath))
		tagWriteValues.extend([outfeedNow-(dayRunTime/60)*targetRate*.9,
		                       outfeedNow-(shiftRunTime/60)*targetRate*.9,
		                       outfeedNow-(hourRunTime/60)*targetRate*.9])

		tagWritePaths.append("%s/DayOee/StartReject"%(linePath))
		tagWritePaths.append("%s/ShiftOee/StartReject"%(linePath))
		tagWritePaths.append("%s/HourOee/StartReject"%(linePath))
		tagWriteValues.extend([rejectNow-(dayRunTime/60)*targetRate*.05,
		                       rejectNow-(shiftRunTime/60)*targetRate*.03,
		                       rejectNow-(hourRunTime/60)*targetRate*.01])
		
		targetRateHistory = launchpad.oee.getTargetRateDataset("default", 15.0)

		dayTargetRateHistory = system.dataset.setValue(targetRateHistory, 0, "SecondsElapsed", system.date.secondsBetween(dayStartTime,now))  
		dayTargetRateHistory = system.dataset.setValue(dayTargetRateHistory, 0, "SecondsRunning", dayRunTime)  
		dayTargetRateHistory = system.dataset.setValue(dayTargetRateHistory, 0, "SecondsFaulted", dayDownTime)  
		dayTargetRateHistory = system.dataset.setValue(dayTargetRateHistory, 0, "SecondsIdle", 0)  
		tagWritePaths.append("%s/DayOee/TargetRateHistory" %(linePath))
 
		# No shift is current on a gateway whose roster was just written.
		shiftElapsed = system.date.secondsBetween(shiftStartTime, now) if shiftStartTime else 0
		shiftTargetRateHistory = system.dataset.setValue(targetRateHistory, 0, "SecondsElapsed", shiftElapsed)
		shiftTargetRateHistory = system.dataset.setValue(shiftTargetRateHistory, 0, "SecondsRunning", shiftRunTime)  
		shiftTargetRateHistory = system.dataset.setValue(shiftTargetRateHistory, 0, "SecondsFaulted", shiftDownTime)  
		shiftTargetRateHistory = system.dataset.setValue(shiftTargetRateHistory, 0, "SecondsIdle", 0)  
		tagWritePaths.append("%s/ShiftOee/TargetRateHistory" %(linePath))
		
		hourTargetRateHistory = system.dataset.setValue(targetRateHistory, 0, "SecondsElapsed", system.date.secondsBetween(hourStartTime,now))  
		hourTargetRateHistory = system.dataset.setValue(hourTargetRateHistory, 0, "SecondsRunning", hourRunTime)  
		hourTargetRateHistory = system.dataset.setValue(hourTargetRateHistory, 0, "SecondsFaulted", hourDownTime)  
		hourTargetRateHistory = system.dataset.setValue(hourTargetRateHistory, 0, "SecondsIdle", system.date.secondsBetween(hourStartTime,now)-hourRunTime-hourDownTime)   
		tagWritePaths.append("%s/HourOee/TargetRateHistory" %(linePath))
		
		tagWriteValues.extend([dayTargetRateHistory, shiftTargetRateHistory, hourTargetRateHistory])
		
		tagWritePaths.append("%s/Enabled" %(linePath))
		tagWriteValues.append(1)
		
		if currentShift>0:
			tagWritePaths.append("%s/ShiftOee/StartTime"%(linePath))
			tagWriteValues.append(shiftStartTime)
			tagWritePaths.append("%s/ShiftOee/Current"%(linePath))
			tagWriteValues.append(currentShift)
			
		system.tag.writeBlocking(tagWritePaths, tagWriteValues)
	openCurrentRows()


_ROWS, _NOTES = ReentrantLock(), ReentrantLock()  # opening a row; the notes of the intervals that began again


def _hourOf(moment):
	"""Return the start of the hour a time is in; hour rows are kept under it, whatever second the interval began."""
	return system.date.fromMillis(system.date.toMillis(
		system.date.setTime(moment, system.date.getHour24(moment), 0, 0)) // 1000 * 1000)


def recordHourStart(hour, startTime, lineName, lineValue ):
	"""Insert the opening row for an hour; does nothing if lineValue is None, or if the hour has its row already."""
	if lineValue is None:
		return
	params = []
	tagFolder = BASE_TAG_FOLDER
	now = system.date.now()
	day = system.date.setTime(now, 0, 0, 0)
	params.append(now)
	params.append(system.date.format(now,"yyyy-MM-dd HH:mm:ss"))
	params.append(lineValue["Schedule"]["CurrentShift"])
	params.append(lineName)
	params.append(tagFolder)
	params.append(day)
	params.append(_hourOf(startTime))
	params.append(hour)
	params.append(0)
	params.append(0)
	params.append(0)
	params.append(0)
	params.append(lineValue["Plc"]["ProductionCounter"])
	params.append(lineValue["Plc"]["ProductionCounter"])
	params.append(0)
	params.append(lineValue["Plc"]["RejectCounter"])
	params.append(lineValue["Plc"]["RejectCounter"])
	params.append(0)
	params.append(lineValue["Config"]["OutfeedFactor"])
	params.append(lineValue["Config"]["RejectFactor"])
	params.append(lineValue["Config"]["TargetRate"])
	params.append(lineValue["Config"]["RateName"])
	params.append(1)
	params.append(1)
	params.append(1)
	params.append(1)
	params.append(round(lineValue["Config"]["TargetRate"],2))
	params.append(system.date.format(now,"yyyy-MM-dd HH:mm:ss" ))

	# The interval can start twice in one hour, after a restart or a repaired anchor: the row that is there is the record of it.
	hourStart = _hourOf(startTime)
	_ROWS.lock()
	try:
		if long(system.date.toMillis(hourStart)) not in launchpad.store.starts(launchpad.store.HOUR, hourStart).get(lineName, ()):
			launchpad.store.insert(launchpad.store.HOUR, HOUR_START_COLUMNS, params)
	finally:
		_ROWS.unlock()
	


def _date(value):
	"""Return a time read as part of a whole line, where it is a number of ms, as a date; None stays None."""
	return system.date.fromMillis(long(value)) if isinstance(value, (int, long, float)) else value


def _notes(change=None):
	"""Return what is known of the intervals that began again, after change(notes) if given: {row: [began, earlier figures, gone on]}."""
	# In the Java system properties: they last as long as the gateway runs, as the tags' counting does, and a project saved
	# meanwhile does not clear them.
	_NOTES.lock()
	try:
		notes = system.util.jsonDecode(System.getProperty("launchpad.oee.earlier") or "{}")
		if change:
			change(notes)
			System.setProperty("launchpad.oee.earlier", system.util.jsonEncode(notes))
		return notes
	finally:
		_NOTES.unlock()


def _note(key, began, earlier, goneOn):
	def change(notes):
		# One for each line and interval is enough: the row before it is closed.
		for old in [k for k in notes.keys() if k.rsplit(" ", 1)[0] == key.rsplit(" ", 1)[0]]:
			del notes[old]
		notes[key] = [began, earlier, goneOn]
	_notes(change)


def _earlier(table, row, columns, elapsed):
	"""Return (what the row had before the tags began counting again, the seconds their start time is early by); zeros where they did not."""
	# A restart, a line switched off and on and a repaired anchor each start the tags from nothing in the middle of an hour or
	# shift. The row goes on: what it had is added to what the tags count from there.
	nothing = [0] * 7
	lineName, start = row[0][2], long(system.date.toMillis(row[-1][2] if table == launchpad.store.HOUR else row[2][2]))
	held = launchpad.store.figures(table, row, columns[-7:])
	interval = "HourOee" if table == launchpad.store.HOUR else "ShiftOee"
	tag = system.tag.readBlocking(["%s/%s/%s/StartTime" % (BASE_TAG_FOLDER, lineName, interval)])[0]
	if held is None or tag.value is None:
		return nothing, 0
	began = long(system.date.toMillis(tag.value))
	if began < start + 1000:
		return nothing, 0  # they have counted all of it
	key = "%s %s %d" % (table, lineName, start)
	known = _notes().get(key)
	if not known or known[0] != began or held[4] > known[1][4] + elapsed + 5:
		known = [began, held, False]
		_note(key, *known)
	# The tag type starts an interval at the whole minute; until the second it did so the gateway was off.
	late = 0 if known[2] else (long(system.date.toMillis(tag.timestamp)) - began) // 1000
	return list(known[1]), late if 0 < late < 75 else 0


def _withEarlier(table, row, columns, figures, start, now):
	"""Return the figures with what the row had before the tags began counting again added to them."""
	# Both column lists end with: OEE, A, P, Q, U, made, target, rejects, running, elapsed, down, idle.
	earlier, late = _earlier(table, row, columns, figures[-3])
	if not earlier[4]:
		return figures
	made, target, rejects, running, elapsed, down, _idle = [a + (b or 0) for a, b in zip(earlier, figures[-7:])]
	elapsed = max(min(elapsed - late, system.date.secondsBetween(start, now)), running + down, 1)
	a, p = 1.0 * running / elapsed, min(made / target, 1) if target else 1
	q = max(made - rejects, 0) / made if made else 1
	counts = [made, target, rejects, running, elapsed, down, elapsed - running - down]
	return (figures[:-12] + [a * p * q, a, p, q, 1.0 * (running + down) / elapsed]
	        + [int(n) if n == int(n) else n for n in counts])


def _hourFigures(lineValue, hourStartTime, now):
	"""Return the figures of a line's hour so far, in the order of HOUR_END_COLUMNS."""
	params = []
	secondsElapsed = max(min(system.date.secondsBetween(hourStartTime, now), 3600), 1)
	idleSeconds = (secondsElapsed -lineValue["HourOee"]["DownSeconds"] -lineValue["HourOee"]["RunSeconds"]) 

	
	params.append(now)
	params.append(now)
	params.append(lineValue["Plc"]["ProductionCounter"])
	params.append(lineValue["Plc"]["RejectCounter"])
	
	runSeconds = lineValue["HourOee"]["RunSeconds"]
	duration = lineValue["HourOee"]["Duration"]
	oee_u = lineValue["HourOee"]["U"]
	# Idle of 5 s or less is rounding at the interval edge; fold it into run time.
	if idleSeconds <= 5:
		runSeconds = min(runSeconds + idleSeconds,duration)
		idleSeconds = 0
		oee_u =1

	ooe_a  = 1.0*runSeconds/secondsElapsed
	if runSeconds >0:
		ooe_p =  lineValue["HourOee"]["P"]
	else:
		ooe_p = 1
	ooe_q =  lineValue["HourOee"]["Q"]
	oee_u = (1.0*secondsElapsed-idleSeconds)/secondsElapsed
	
	params.append(ooe_p * ooe_q* ooe_a)
	params.append(ooe_a)
	params.append(ooe_p)
	params.append(lineValue["HourOee"]["Q"])
	params.append(oee_u)
	
	params.append(lineValue["HourOee"]["ProductionCount"])
	params.append(lineValue["HourOee"]["TargetProductionCount"])
	params.append(lineValue["HourOee"]["RejectCount"])
	params.append(lineValue["HourOee"]["RunSeconds"])
	params.append(secondsElapsed)
	params.append(lineValue["HourOee"]["DownSeconds"])
	params.append(idleSeconds)
	return params


def recordHourEnd(lineName,  lineValue, hourStartTime):
	"""Update the row for the hour starting at hourStartTime with its final figures; does nothing if lineValue is None."""
	now = system.date.now()
	# An hour that began longer ago was cut off by a stopped gateway: what was counted since is not that hour's.
	if lineValue is None or system.date.secondsBetween(hourStartTime, now) > 3900:
		return
	_updateHour(lineName, lineValue, hourStartTime, now)


def _updateHour(lineName, lineValue, hourStartTime, now):
	hour = _hourOf(hourStartTime)
	row = [("line_name", launchpad.store.EQ, lineName), ("hour_timestamp", launchpad.store.EQ, hour)]
	figures = _withEarlier(launchpad.store.HOUR, row, HOUR_END_COLUMNS, _hourFigures(lineValue, hourStartTime, now), hour, now)
	launchpad.store.update(launchpad.store.HOUR, row, HOUR_END_COLUMNS, figures)


def _countAtRate(linePath, intervals, rate, rateName):
	"""Add the rate to each interval's rate history, and add it again if the timer script lands on top of it."""
	paths = ["%s/%s/TargetRateHistory" % (linePath, interval) for interval in intervals]

	def lost():
		out = []
		for path, held in zip(paths, system.tag.readBlocking(paths)):
			if held.value.getValueAt(held.value.rowCount - 1, "RateValue") != rate:
				out.append((path, system.dataset.addRow(held.value, [rateName, rate, 0, 0, 0, 0])))
		if out:
			system.tag.writeBlocking([path for path, _history in out], [history for _path, history in out])
		return bool(out)

	def watch():
		# The timer script reads, adds a second and writes back, once a second; three looks in a row clear of it will do.
		clear = 0
		while clear < 3:
			Thread.sleep(1000)
			if system.tag.readBlocking([linePath + "/Config/TargetRate"])[0].value != rate:
				return  # set again since, or put back
			clear = 0 if lost() else clear + 1

	lost()
	system.util.invokeAsynchronous(watch)


def recordShiftRateChange(shift,  lineName,  lineBasePath, newTargetRate, newTargetRateName):
	"""Append a target rate change to the shift's rate history tag and to the open shift row."""
	_countAtRate("%s/%s" % (lineBasePath, lineName), ["ShiftOee"], newTargetRate, newTargetRateName)

	linePath = "%s/%s" % (lineBasePath, lineName)
	held = system.tag.readBlocking(["%s/ShiftOee/StartTime" % linePath, "%s/Schedule/%s/StartTime" % (linePath, shift)])
	row = _openShift(shift, lineName, held[0].value, held[1].value)
	if row is None:
		return
	launchpad.store.appendText(
		launchpad.store.SHIFT, row,
		{"shift_rates": round(newTargetRate, 2),
		 "rate_name": newTargetRateName,
		 "shift_timestamps": system.date.format(system.date.now(),
		                                        "yyyy-MM-dd HH:mm:ss")})

def recordHourRateChange(hourTimestamp,  lineName, lineBasePath, newTargetRate, newTargetRateName):
	"""Append a target rate change to the day and hour rate history tags and to the hour row."""
	_countAtRate("%s/%s" % (lineBasePath, lineName), ["DayOee", "HourOee"], newTargetRate, newTargetRateName)

	launchpad.store.appendText(
		launchpad.store.HOUR,
		[("line_name", launchpad.store.EQ, lineName),
		 ("hour_timestamp", launchpad.store.EQ, _hourOf(hourTimestamp))],
		{"hour_rates": round(newTargetRate, 2),
		 "rate_name": newTargetRateName,
		 "hour_timestamps": system.date.format(system.date.now(),
		                                       "yyyy-MM-dd HH:mm:ss")})
	
	
def _rosterTime(hhmm, now):
	"""Return the last time the clock showed hhmm, to the second."""
	start = system.date.setTime(now, int(hhmm) // 100, int(hhmm) % 100, 0)
	start = start if start <= now else system.date.addDays(start, -1)
	return system.date.fromMillis(system.date.toMillis(start) // 1000 * 1000)


def _openShift(shift, lineName, began, rosterStart):
	"""Return the match of the open row of the shift in progress or just ending, or None where it has none."""
	# Shift names repeat every day, and a shift cut off by a stopped gateway keeps its row without an end. So the row has to
	# have begun no earlier than this shift did: by its interval, or by the roster (HHMM) where that was started late.
	now = system.date.now()
	since = began or now
	if rosterStart is not None:
		since = min(since, _rosterTime(rosterStart, now))
	since = max(system.date.addMinutes(since, -1), system.date.addHours(now, -24))
	starts = [start for start, isOpen in launchpad.store.shiftRows(lineName, shift, since) if isOpen]
	if not starts:
		return None
	return [("line_name", launchpad.store.EQ, lineName), ("shift", launchpad.store.EQ, shift),
	        ("shift_start", launchpad.store.EQ, system.date.fromMillis(max(starts))), ("shift_end", launchpad.store.ISNULL, None)]


def _shiftFigures(lineValue, now):
	"""Return the figures of a line's shift so far, in the order of SHIFT_PROGRESS_COLUMNS."""
	params = []
	runSeconds = lineValue["ShiftOee"]["RunSeconds"]
	idleSeconds = lineValue["ShiftOee"]["IdleSeconds"]
	oee_u = lineValue["ShiftOee"]["U"]
	duration = lineValue["ShiftOee"]["Duration"]
	# Idle of 5 s or less is rounding at the interval edge; fold it into run time.
	if idleSeconds <= 5:		
		runSeconds = min(runSeconds + idleSeconds,duration)
		idleSeconds = 0	
		oee_u =1
		
	params.append(now)
	params.append(now)
	params.append(lineValue["Plc"]["ProductionCounter"])
	params.append(lineValue["Plc"]["RejectCounter"])
	params.append(lineValue["ShiftOee"]["O"])
	params.append(lineValue["ShiftOee"]["A"])
	params.append(lineValue["ShiftOee"]["P"])
	params.append(lineValue["ShiftOee"]["Q"])
	params.append(oee_u)
	
	params.append(lineValue["ShiftOee"]["ProductionCount"])
	params.append(lineValue["ShiftOee"]["TargetProductionCount"])
	params.append(lineValue["ShiftOee"]["RejectCount"])
	params.append(runSeconds)
	params.append(lineValue["ShiftOee"]["SecondsElapsed"])
	params.append(lineValue["ShiftOee"]["DownSeconds"])
	params.append(idleSeconds)
	return params


def _updateShift(shift, lineName, lineValue, shiftStart, now, end=None):
	row = _openShift(shift, lineName, shiftStart, lineValue["Schedule"][str(shift)]["StartTime"])
	if row is None:
		return
	columns = SHIFT_PROGRESS_COLUMNS
	params = _withEarlier(launchpad.store.SHIFT, row, columns, _shiftFigures(lineValue, now), row[2][2], now)
	if end is not None:
		columns, params = columns + ["shift_end"], params + [end]
	launchpad.store.update(launchpad.store.SHIFT, row, columns, params)


def recordShiftEnd(shift, lineName,  lineValue, shiftStart):
	"""Close the row of the shift that began at shiftStart with its final figures; does nothing if lineValue is None."""
	if lineValue is not None:
		now = system.date.now()
		_updateShift(shift, lineName, lineValue, shiftStart, now, now)


def recordProgress():
	"""Bring the rows of the hour and the shift in progress up to date, so that a stopped gateway leaves what was counted."""
	for lineName in getLineNames(BASE_TAG_FOLDER):
		lineValue = system.tag.readBlocking(["%s/%s" % (BASE_TAG_FOLDER, lineName)])[0].value
		if lineValue is None or not lineValue["Enabled"]:
			continue
		# While the tags load again they read nothing for a moment: the next minute will do.
		if None in [lineValue["Plc"][leaf] for leaf in ("ProductionCounter", "RejectCounter")] + [
			lineValue[iv][leaf] for iv in ("HourOee", "ShiftOee") for leaf in ("ProductionCount", "RejectCount", "TargetProductionCount", "RunSeconds",
			                                                                   "DownSeconds", "IdleSeconds", "SecondsElapsed")]:
			continue
		now = system.date.now()
		# Only an interval the tags are in themselves: one missed while the gateway was off is for healAnchors to start.
		hourStart = _date(lineValue["HourOee"]["StartTime"])
		if hourStart and _hourOf(hourStart) == _hourOf(now):
			_updateHour(lineName, lineValue, hourStart, now)
		shift = lineValue["Schedule"]["CurrentShift"]
		rosterStart, began = _date(lineValue["Schedule"]["CurrentShiftStartTime"]), _date(lineValue["ShiftOee"]["StartTime"])
		if shift and rosterStart and began and system.date.secondsBetween(rosterStart, began) > -60:
			_updateShift(shift, lineName, lineValue, began, now)


def checkCounters(logger):
	"""Put a wrong counter right, and write down what has been counted: after an upgrade a restart follows."""
	healed = healAnchors(logger)
	recordProgress()
	return healed


def everyMinute(logger):
	"""Put right what a stopped gateway missed, and bring the rows of the hour and the shift in progress up to date."""
	healAnchors(logger)
	closeCutOff()
	goOn(logger)
	recordProgress()


def _rateRow(name, rate, figures):
	"""Return the rate history row of what was counted before, at the one rate that gives its target."""
	_made, target, _rejects, running, elapsed, down, idle = figures
	return [name, 60.0 * target / running if running else float(rate), int(elapsed), int(running), int(down), int(idle)]


def goOn(logger):
	"""Put the hour, shift and day tags that began again in the middle back to what the rows had, with what was counted since added."""
	HEADERS = ["RateName", "RateValue", "SecondsElapsed", "SecondsRunning", "SecondsFaulted", "SecondsIdle"]
	LEAVES = ("StartTime", "StartCounter", "StartReject", "SecondsElapsed", "RunSeconds", "DownSeconds", "TargetRateHistory")
	LINE = ("Enabled", "Plc/State", "Plc/ProductionCounter", "Plc/RejectCounter", "Config/OutfeedFactor", "Config/RejectFactor",
	        "Config/TargetRate", "Config/RateName", "Schedule/CurrentShift")
	plans, writes = [], []
	for lineName in getLineNames(BASE_TAG_FOLDER):
		base = "%s/%s/" % (BASE_TAG_FOLDER, lineName)
		now = system.date.now()
		read = system.tag.readBlocking([base + leaf for leaf in LINE]
		                               + ["%s%sOee/%s" % (base, iv, leaf) for iv in ("Hour", "Shift", "Day") for leaf in LEAVES])
		enabled, state, raw, rawReject, factor, rejectFactor, rate, rateName, shift = [v.value for v in read[:9]]
		tags = dict([(iv, read[9 + 7 * n:16 + 7 * n]) for n, iv in enumerate(("Hour", "Shift", "Day"))])
		# One that began this moment is not settled yet: the next minute will do.
		if not enabled or None in [v.value for v in read[:7] + read[9:]] or min([system.date.secondsBetween(t[0].timestamp, now) for t in tags.values()]) < 5:
			continue
		hour, day = _hourOf(now), system.date.fromMillis(system.date.toMillis(system.date.setTime(now, 0, 0, 0)) // 1000 * 1000)
		rows = {"Hour": (launchpad.store.HOUR, [("line_name", launchpad.store.EQ, lineName), ("hour_timestamp", launchpad.store.EQ, hour)], HOUR_END_COLUMNS, hour)}
		if shift:
			roster = system.tag.readBlocking(["%sSchedule/%s/StartTime" % (base, shift)])[0].value
			row = _openShift(shift, lineName, tags["Shift"][0].value, roster)
			if row:
				rows["Shift"] = (launchpad.store.SHIFT, row, SHIFT_PROGRESS_COLUMNS, row[2][2])
		counted = {}
		for iv in ("Hour", "Shift", "Day"):
			start, counter, reject, elapsed, running, down, history = [v.value for v in tags[iv]]
			history = [[history.getValueAt(r, c) for c in range(6)] for r in range(history.rowCount)]
			# A PLC counter that goes back to zero in the moment the line starts is allowed for by two tag scripts, and what it
			# had stays in. No line makes that in so short a time: what was made is what the counter shows since.
			most = 3 * (rate or 15) * max(elapsed, 60) / 60.0 + 10
			if iv != "Day" and raw - counter > most and system.date.toMillis(start) >= system.date.toMillis(hour if iv == "Hour" else rows.get(iv, (0, 0, 0, start))[3]) + 1000:
				counter = 0 if raw <= most else raw
				reject = 0 if rawReject <= raw - counter else rawReject
			since = [(raw - counter) * factor, sum([h[3] / 60.0 * h[1] for h in history]), (rawReject - reject) * rejectFactor, running, elapsed, down, 0]
			if iv == "Day":
				# The day has no row of its own: it is its hours before this one, and this one.
				key = "day %s %d" % (lineName, system.date.toMillis(day))
				known = _notes().get(key)
				if system.date.toMillis(start) < system.date.toMillis(day) + 1000 or (known and known[0] == long(system.date.toMillis(start))):
					continue
				before, boundary = launchpad.store.hoursTogether(lineName, day, hour), day
				since, history = counted["Hour"]
				late = 0
			else:
				counted[iv] = (since, history)
				if iv not in rows or system.date.toMillis(start) < system.date.toMillis(rows[iv][3]) + 1000:
					continue
				table, row, columns, boundary = rows[iv]
				before, late = _earlier(table, row, columns, elapsed)
				key = "%s %s %d" % (table, lineName, system.date.toMillis(boundary))
			if before[4] + since[4] <= elapsed + (5 if iv == "Day" else 0):
				continue
			since = since[:4] + [max(since[4] - late, since[3] + since[5])] + since[5:]
			total = [x + y for x, y in zip(before, since)]
			if before[4]:
				history = [_rateRow(rateName, rate, before)] + history
			if iv == "Hour":
				counted[iv] = (total, history)
			began = max(system.date.toMillis(now) - long(total[4]) * 1000, system.date.toMillis(boundary))
			path = "%s%sOee/" % (base, iv)
			writes += [(path + "StartTime", system.date.fromMillis(began)),
			           (path + "StartCounter", raw - total[0] / (factor or 1)), (path + "StartReject", rawReject - total[2] / (rejectFactor or 1))]
			plans.append((path, base + "Plc/State", now, int(total[3]), int(total[5]), history))
			_note(key, long(began), [0] * 7, True)
	if not plans:
		return
	system.tag.writeBlocking([path for path, _value in writes], [value for _path, value in writes])
	# The timer script takes the earlier start for time that has just gone by, and adds it to what the line is doing now. So the
	# seconds are written after it has, and again if it lands on top of them; three looks in a row clear of it will do.
	clear = 0
	for _look in range(20):
		Thread.sleep(1000)
		held = system.tag.readBlocking([path + leaf for path, _s, _n, _r, _d, _h in plans for leaf in ("RunSeconds", "DownSeconds", "TargetRateHistory")]
		                               + [plan[1] for plan in plans])
		lost = []
		for n, (path, _state, read, running, down, history) in enumerate(plans):
			gone = system.date.secondsBetween(read, system.date.now())
			isRunning, isDown, rates = [v.value for v in held[3 * n:3 * n + 3]]
			if running <= isRunning <= running + gone + 2 and down <= isDown <= down + gone + 2 and rates.rowCount >= len(history) and abs(rates.getValueAt(0, 3) - history[0][3]) < 1:
				continue
			state = held[3 * len(plans) + n].value
			ran, stood = gone if state == 1 else 0, gone if state == 2 else 0
			last = history[-1]
			rates = history[:-1] + [[last[0], last[1], last[2] + gone, last[3] + ran, last[4] + stood, last[5] + gone - ran - stood]]
			lost += [(path + "RunSeconds", running + ran), (path + "DownSeconds", down + stood),
			         (path + "TargetRateHistory", system.dataset.toDataSet(HEADERS, [[r[0], float(r[1])] + [int(v) for v in r[2:]] for r in rates]))]
		if lost:
			system.tag.writeBlocking([path for path, _value in lost], [value for _path, value in lost])
		clear = 0 if lost else clear + 1
		if clear == 3:
			break
	logger.info("%d interval(s) go on from what their rows had: %s" % (len(plans), ", ".join([plan[0][len(BASE_TAG_FOLDER) + 1:-1] for plan in plans])))


def closeCutOff():
	"""Close the rows of shifts that were cut off by a stopped gateway and are over, at the last moment they were counted."""
	now = system.date.now()
	# Between an import and the first Setup there may be nowhere to keep a row, and no line is enabled.
	lines = getLineNames(BASE_TAG_FOLDER)
	if not lines or not [v for v in system.tag.readBlocking(["%s/%s/Enabled" % (BASE_TAG_FOLDER, line) for line in lines]) if v.value]:
		return
	for lineName, shift, start, counted in launchpad.store.openShifts():
		if system.date.toMillis(now) - counted < 90000:
			continue
		held = system.tag.readBlocking(["%s/%s/Schedule/%s" % (BASE_TAG_FOLDER, lineName, leaf) for leaf in ("CurrentShift", "CurrentShiftStartTime")])
		if None in [v.value for v in held] or (unicode(held[0].value) == unicode(shift) and start >= system.date.toMillis(held[1].value) - 60000):
			continue
		launchpad.store.update(launchpad.store.SHIFT, [
			("line_name", launchpad.store.EQ, lineName), ("shift", launchpad.store.EQ, shift),
			("shift_start", launchpad.store.EQ, system.date.fromMillis(start)), ("shift_end", launchpad.store.ISNULL, None)],
			["shift_end"], [system.date.fromMillis(counted)])


def recordShiftStart(shift, lineName, lineValue, startTime=None):
	"""Insert the opening row for a shift begun at startTime, or where its roster has it if None; does nothing if lineValue is None."""
	if lineValue is None:
		return
	params = []
	tagFolder = BASE_TAG_FOLDER
	now = system.date.now()
	params.append(now)
	params.append(system.date.format(now,"yyyy-MM-dd HH:mm:ss"))
	params.append(shift)
	params.append(lineName)
	params.append(tagFolder)
	if startTime is None:
		startTime = _rosterTime(lineValue["Schedule"][str(shift)]["StartTime"], now)
		if launchpad.store.shiftRows(lineName, shift, startTime):
			# Left and come back to: this is a second part of it.
			startTime = system.date.addSeconds(system.date.addMillis(now, 0-system.date.getMillis(now)), 0-system.date.getSecond(now))
	params.append(startTime)
	params.append(None)
	params.append(0)
	params.append(0)
	params.append(0)
	params.append(0)
	params.append(lineValue["Plc"]["ProductionCounter"])
	params.append(lineValue["Plc"]["ProductionCounter"])
	params.append(0)
	params.append(lineValue["Plc"]["RejectCounter"])
	params.append(lineValue["Plc"]["RejectCounter"])
	params.append(0)
	params.append(lineValue["Config"]["OutfeedFactor"])
	params.append(lineValue["Config"]["RejectFactor"])
	params.append(lineValue["Config"]["TargetRate"])
	params.append(lineValue["Config"]["RateName"])
	params.append(1)
	params.append(1)
	params.append(1)
	params.append(1)
	params.append(round(lineValue["Config"]["TargetRate"],2))
	params.append(system.date.format(now,"yyyy-MM-dd HH:mm:ss" ))

	# A Setup, a repair and the tag script can each come to open the same shift, and a roster switched off and on within one
	# minute starts it twice: the row that is there is the record of it.
	_ROWS.lock()
	try:
		if (not _openShift(shift, lineName, startTime, lineValue["Schedule"][str(shift)]["StartTime"])
		    and long(system.date.toMillis(startTime)) not in [start for start, _isOpen in launchpad.store.shiftRows(lineName, shift, startTime)]):
			launchpad.store.insert(launchpad.store.SHIFT, SHIFT_START_COLUMNS, params)
	finally:
		_ROWS.unlock()


def openCurrentRows(settled=0):
	"""Open a row on every line for the hour and the shift in progress, where there is none and it began `settled` seconds ago or more."""
	# The tag scripts open a row only when an hour or shift begins, so the one a seeding or a restart lands in would never be recorded.
	now = system.date.now()
	hourStart = _hourOf(now)
	hours = None
	for lineName in getLineNames(BASE_TAG_FOLDER):
		lineValue = system.tag.readBlocking(["%s/%s" % (BASE_TAG_FOLDER, lineName)])[0].value
		# Between an import and the first Setup no line is enabled, and there may be nowhere to keep a row.
		if lineValue is None or (settled and not lineValue["Enabled"]):
			continue
		if hours is None:
			hours = launchpad.store.starts(launchpad.store.HOUR, hourStart)
		if system.date.secondsBetween(hourStart, now) >= settled and long(system.date.toMillis(hourStart)) not in hours.get(lineName, ()):
			recordHourStart(system.date.getHour24(now), now, lineName, lineValue)
		shift, shiftStart = lineValue["Schedule"]["CurrentShift"], _date(lineValue["Schedule"]["CurrentShiftStartTime"])
		# The schedule publishes the two one after the other; without the start, a later call opens the row.
		if shift and shiftStart and system.date.secondsBetween(shiftStart, now) >= settled:
			rows = launchpad.store.shiftRows(lineName, shift, shiftStart)
			if not rows:
				recordShiftStart(shift, lineName, lineValue, shiftStart)
			elif system.date.secondsBetween(shiftStart, now) >= 5 and not [start for start, isOpen in rows if isOpen]:
				# Closed by a schedule that left the shift and came straight back, as it does while tags load or a time is edited.
				launchpad.store.update(launchpad.store.SHIFT, [
					("line_name", launchpad.store.EQ, lineName), ("shift", launchpad.store.EQ, shift),
					("shift_start", launchpad.store.EQ, system.date.fromMillis(max(rows)[0]))], ["shift_end"], [None])


def makeHistory(lineName, tx=None, wanted=None):
	"""Insert 31 days of generated shift rows for the line, then its hourly history; only where wanted(table, start), if given."""
	from random import randrange

	now = system.date.now()
	startProductionCount = 100
	startRejectCount = 10
	tagFolder = BASE_TAG_FOLDER
	for day in range(30,-1,-1):
		
		shiftDay = system.date.addDays(now, 0-day)
		for shift in [1,2,3]:
			params = []
			if shift == 1:
				startTime = system.date.setTime(system.date.addDays(shiftDay,-1), 22, 0, 0)
				stopTime = system.date.setTime(shiftDay, 6, 0, 0)
			elif shift == 2:
				startTime = system.date.setTime(shiftDay, 6, 0, 0)
				stopTime = system.date.setTime(shiftDay, 14, 0, 0)
			else:
				startTime = system.date.setTime(shiftDay, 14, 0, 0)
				stopTime = system.date.setTime(shiftDay, 22, 0, 0)
			targetRate = 15
			if system.date.minutesBetween(now, stopTime) >0:
				# The shift in progress gets an open starter row; the insert below is skipped for it.
				stopTime = None
				shiftSeconds = 0
				runSeconds = 0
				targetCount = 0
				a = 1
				p = 1
				q = 1
				shiftProduction = 0
				shiftReject = 0
				startProductionCount = 0
				startRejectCount = 0
			else:
				shiftSeconds = system.date.secondsBetween(startTime, stopTime)
				runSeconds = shiftSeconds - randrange(120,3600)
				targetCount = (runSeconds/60.0) * targetRate
				a = 1.0*runSeconds/shiftSeconds
				shiftProduction = 7200 -  randrange(1000,3000)
				shiftReject = randrange(10,100)
				# Capped at 100% so generated performance stays physical.
				p = min(((1.0/targetRate)*shiftProduction)/(runSeconds/60.0), 1.0)
				q = (shiftProduction-shiftReject)/(1.0*shiftProduction)

			# Stopped time is split between breakdown and idle, as in makeHourlyHistory.
			shiftIdle = int((shiftSeconds-runSeconds) * randrange(20, 55) / 100.0)
			params.extend([now, stopTime, shift, lineName, tagFolder, startTime, stopTime, shiftSeconds, runSeconds, (shiftSeconds-runSeconds)-shiftIdle, shiftIdle])
			params.extend([startProductionCount, startProductionCount+shiftProduction, shiftProduction, targetCount ])
			params.extend([startRejectCount, startRejectCount+shiftReject, shiftReject])
			params.extend([1,1,15,"default"])
			params.extend([a, p, q, a*p*q])
			params.extend(["default",stopTime])
			if stopTime and (wanted is None or wanted(launchpad.store.SHIFT, startTime)):
				launchpad.store.insert(launchpad.store.SHIFT,
				                       SHIFT_HISTORY_COLUMNS, params, tx)
			startProductionCount += shiftProduction
			startRejectCount += shiftReject
	makeHourlyHistory(lineName, tx, wanted)
	
def makeHourlyHistory(lineName, tx=None, wanted=None):
	"""Insert 32 days of generated hour rows for the line, excluding the hour in progress."""
	from random import randrange
	tagFolder = BASE_TAG_FOLDER
	now = system.date.now()
	
	startProductionCount = 100
	startRejectCount = 10
	# The current hour belongs to the live engine (recordHourStart/recordHourEnd), so skip it.
	currentHourStart = system.date.setTime(now, system.date.getHour24(now), 0, 0)
	for day in range(31,-1,-1):
		hourStartTime = system.date.addDays(now, 0-day)
		params = []
		for hour in range(24):


			hourStartTime = system.date.setTime(hourStartTime, hour,0,0)
			if hourStartTime < currentHourStart and (wanted is None or wanted(launchpad.store.HOUR, hourStartTime)):
				dayTimestamp = system.date.setTime(hourStartTime, 0, 0, 0)
	
				targetRate = 15
				elapsedSeconds = min(system.date.secondsBetween( hourStartTime, now), 3600)
				if elapsedSeconds == 3600:
					runSeconds = elapsedSeconds - randrange(120,480)
					hourProduction = 900 -  randrange(50,150)
					# Stopped time is split between breakdown and idle.
					stoppedSeconds = elapsedSeconds - runSeconds
					idleSeconds = int(stoppedSeconds * randrange(20, 55) / 100.0)
					downSeconds = stoppedSeconds - idleSeconds
				else:
					runSeconds = elapsedSeconds
					downSeconds = 0
					idleSeconds = 0
					hourProduction = runSeconds/60 * targetRate


				hourReject = randrange(0,20)
				
				targetCount = (runSeconds/60.0) * targetRate
				a = 1.0*runSeconds/elapsedSeconds
				p = min(((1.0/targetRate)*hourProduction)/(runSeconds/60.0), 1.0)
				if hourProduction >0:
					q = (hourProduction-hourReject)/(1.0*hourProduction)
				else:
					q = 1
				
				params.extend([hourStartTime, hourStartTime, 0, dayTimestamp, hourStartTime, hour, lineName, tagFolder, elapsedSeconds, runSeconds, downSeconds, idleSeconds])
				params.extend([startProductionCount, startProductionCount+hourProduction, hourProduction, targetCount])
				params.extend([startRejectCount, startRejectCount+hourReject, hourReject])
				params.extend([1,1,15,"default"])
				# Utilisation: share of the hour that was not idle.
				u = (1.0*elapsedSeconds - idleSeconds)/elapsedSeconds
				params.extend([a, p, q, u, a*p*q])
				params.extend(["default",hourStartTime])	
				startProductionCount += hourProduction
				startRejectCount += hourReject
		
		if params:
			# `params` holds a whole day of hours end to end: one multi-row insert per day.
			launchpad.store.insertMany(launchpad.store.HOUR,
			                           HOUR_HISTORY_COLUMNS, params, tx)
	  
	
def initTables():
	"""Create the OEE tables and indexes, or the file store's directories on an edition without a database."""
	sql = """
	CREATE TABLE IF NOT EXISTS ex_launchpad_oee_config (
	  id INTEGER PRIMARY KEY,
	  utc_timestamp INTEGER,
	  stat_timestamp TIMESTAMP,
	  shift TEXT,
	  hour_of_day INTEGER,
	  line_name TEXT,


	  outfeed_factor REAL,
	  reject_factor REAL,
	  target_rate INTEGER,
	  rate_name TEXT
	
	);
	
	
	
	
	CREATE TABLE IF NOT EXISTS ex_launchpad_oee_shift (
	  id INTEGER PRIMARY KEY,
	  utc_timestamp INTEGER,
	  stat_timestamp TIMESTAMP,
	  shift TEXT,
	  line_name TEXT,
	  tag_folder TEXT,
	  shift_start TIMESTAMP,
	  shift_end TIMESTAMP,
	  shift_seconds_elapsed INTEGER DEFAULT 0 ,
	  shift_running_seconds INTEGER DEFAULT 0 ,
	  shift_down_seconds INTEGER DEFAULT 0 ,
	  shift_idle_seconds INTEGER DEFAULT 0 ,
	  start_production_count INTEGER DEFAULT 0 ,
	  raw_production_count INTEGER DEFAULT 0 ,
	  shift_production_count INTEGER DEFAULT 0  ,
	  target_production_count INTEGER DEFAULT 0 ,
	  start_reject_count INTEGER DEFAULT 0 ,
	  raw_reject_count INTEGER DEFAULT 0 ,
	  shift_reject_count INTEGER DEFAULT 0 ,  
	  outfeed_factor REAL,
	  reject_factor REAL,
	  target_rate INTEGER,
	  rate_name TEXT,        
	  shift_oee_a REAL DEFAULT 1 ,
	  shift_oee_p REAL DEFAULT 1 ,
	  shift_oee_q REAL DEFAULT 1 ,
	  shift_oee_u REAL DEFAULT 1 ,
	  shift_oee REAL DEFAULT 1 ,
	  shift_rates TEXT ,
	  shift_timestamps TEXT  
	
	);
	
	
	CREATE TABLE IF NOT EXISTS ex_launchpad_oee_hour (
	  id INTEGER PRIMARY KEY,
	  utc_timestamp INTEGER,
	  stat_timestamp TIMESTAMP,
	  shift TEXT,
	  day_timestamp TIMESTAMP, 
	  hour_timestamp TIMESTAMP,
	  hour_of_day INTEGER,
	  line_name TEXT,
	  tag_folder TEXT,

	  hour_seconds_elapsed INTEGER DEFAULT 0 ,
	  hour_seconds_running INTEGER DEFAULT 0 ,
	  hour_down_seconds INTEGER DEFAULT 0  ,
	  hour_idle_seconds INTEGER DEFAULT 0 ,
	  
	  start_production_count INTEGER DEFAULT 0 ,
	  raw_production_count INTEGER DEFAULT 0 ,
	  hour_production_count INTEGER DEFAULT 0 ,
	  target_production_count INTEGER DEFAULT 0 ,
	  
	  start_reject_count INTEGER DEFAULT 0 ,
	  raw_reject_count INTEGER DEFAULT 0 ,
	  hour_reject_count INTEGER DEFAULT 0 , 
	  
	  outfeed_factor REAL,
	  reject_factor REAL,
	  target_rate INTEGER,
	  rate_name TEXT,        
	  hour_oee_a REAL DEFAULT 1 ,
	  hour_oee_p REAL DEFAULT 1 ,
	  hour_oee_q REAL DEFAULT 1 ,
	  hour_oee_u REAL DEFAULT 1 ,
	  hour_oee REAL,
	  hour_rates TEXT ,
	  hour_timestamps TEXT  
	
	);
	
	CREATE TABLE IF NOT EXISTS ex_launchpad_oee_rate (
  	rate_name TEXT,
  	uom TEXT,
  	interval TEXT,
  	target_rate INTEGER
	);
	
	INSERT INTO ex_launchpad_oee_rate (rate_name, uom, target_rate, interval) VALUES ('default', 'units', 15, 'minute');
	
	CREATE UNIQUE INDEX idx_ex_launchpad_oee_rate
    ON ex_launchpad_oee_rate (rate_name);  

	CREATE UNIQUE INDEX idx_ex_launchpad_oee_shift_line
	ON ex_launchpad_oee_shift(shift, line_name, shift_start);  
	
	CREATE UNIQUE INDEX idx_ex_launchpad_oee_hour
	ON ex_launchpad_oee_hour( line_name, hour_timestamp);
	

	CREATE UNIQUE INDEX idx_ex_launchpad_oee_config
	ON ex_launchpad_oee_config( line_name, hour_of_day, shift);
	
	
	"""
	if not launchpad.edition.hasDatabase():
		# No schema to create; the records are files, but the store needs its directories.
		return launchpad.store.ensure()
	system.db.runUpdateQuery(sql, database=db())


def neverRostered():
	"""Return the lines whose shifts are still as the tag definition makes them: all off, at its own times, on a line never started."""
	# All off is not enough: a user may have switched them off. initDemoTags enables a line at the end of its first Setup.
	MADE = [False, 600, 1400, False, 1400, 2200, False, 2200, 600, False]
	fresh = []
	for ln in launchpad.oee.getLineNames(BASE_TAG_FOLDER):
		base = "%s/%s" % (BASE_TAG_FOLDER, ln)
		held = system.tag.readBlocking(["%s/Schedule/%d/%s" % (base, n, leaf) for n in (1, 2, 3)
		                                for leaf in ("ShiftEnabled", "StartTime", "StopTime")] + [base + "/Enabled"])
		for value in held:
			if not value.quality.isGood():
				raise Exception("the shifts of %s cannot be read yet - press Set up again" % ln)
		if [value.value for value in held] == MADE:
			fresh.append(ln)
	return fresh


def setupShifts(lines=None):
	"""Enable a 3 x 8h roster (HHMM ints) on the lines given, every demo line if none are, writing only tags that differ."""
	# Rewriting an unchanged roster still counts as a schedule change and restarts the shift.
	SHIFTS = [(1, 2200, 600), (2, 600, 1400), (3, 1400, 2200)]
	if lines is None:
		lines = launchpad.oee.getLineNames(BASE_TAG_FOLDER)
	paths, values = [], []
	for ln in lines:
		base = "%s/%s/Schedule" % (BASE_TAG_FOLDER, ln)
		for num, start, stop in SHIFTS:
			paths.append("%s/%d/StartTime" % (base, num)); values.append(start)
			paths.append("%s/%d/StopTime" % (base, num)); values.append(stop)
			paths.append("%s/%d/ShiftEnabled" % (base, num)); values.append(True)
	current = system.tag.readBlocking(paths) if paths else []
	writePaths, writeValues = [], []
	for path, wanted, held in zip(paths, values, current):
		if held.value != wanted:
			writePaths.append(path)
			writeValues.append(wanted)
	if writePaths:
		system.tag.writeBlocking(writePaths, writeValues)
	return {"lines": lines, "tagsWritten": len(writePaths),
		"alreadyCorrect": len(paths) - len(writePaths)}


def seedHistory():
	"""Replace the shift and hour history with generated rows in one transaction; rolls back if no hourly rows result."""
	lines = launchpad.oee.getLineNames(BASE_TAG_FOLDER)
	tx = launchpad.store.seedBegin()
	try:
		launchpad.store.deleteAll(launchpad.store.SHIFT, tx)
		launchpad.store.deleteAll(launchpad.store.HOUR, tx)
		for ln in lines:
			launchpad.oee.makeHistory(ln, tx)
		shiftRows = launchpad.store.count(launchpad.store.SHIFT, tx)
		hourRows = launchpad.store.count(launchpad.store.HOUR, tx)
		# The charts read the hour table; never commit it empty.
		if not hourRows:
			raise Exception("the generator produced no hourly rows - keeping the "
				"history that was already there")
		launchpad.store.seedCommit(tx)
	except:
		launchpad.store.seedRollback(tx)
		raise
	finally:
		launchpad.store.seedClose(tx)
	openCurrentRows()
	return {"lines": lines, "shiftRows": shiftRows, "hourRows": hourRows}


def fillHistory():
	"""Add generated rows for the time the gateway was off before this start; an hour or shift that has a row is not touched."""
	now = system.date.now()
	# The hour the gateway came back in has its row within a minute, so the gap is before that one and not before the newest.
	back = long(system.date.toMillis(_hourOf(system.date.fromMillis(ManagementFactory.getRuntimeMXBean().getStartTime()))))
	since = system.date.addDays(system.date.midnight(now), -33)
	held = dict([(table, launchpad.store.starts(table, since)) for table in (launchpad.store.HOUR, launchpad.store.SHIFT)])
	added = {launchpad.store.HOUR: 0, launchpad.store.SHIFT: 0}
	tx = launchpad.store.addBegin()
	try:
		for ln in launchpad.oee.getLineNames(BASE_TAG_FOLDER):
			last = max([h for h in held[launchpad.store.HOUR].get(ln, ()) if h < back] or [0])
			def wanted(table, start):
				start = long(system.date.toMillis(start)) // 1000 * 1000
				if start <= last or start in held[table].get(ln, ()):
					return False
				if table == launchpad.store.SHIFT and [h for h in held[table].get(ln, ()) if start <= h < start + 8 * 3600000]:
					return False  # one of the line's own began in it
				added[table] += 1
				return True
			launchpad.oee.makeHistory(ln, tx, wanted)
		if tx is not None:
			system.db.commitTransaction(tx)
	except:
		if tx is not None:
			system.db.rollbackTransaction(tx)
		raise
	finally:
		if tx is not None:
			system.db.closeTransaction(tx)
	openCurrentRows()
	return {"shiftRows": added[launchpad.store.SHIFT], "hourRows": added[launchpad.store.HOUR]}


def healAnchors(logger=None):
	"""Restart any day, shift or hour interval whose anchor or rollover is wrong, and open its row; writes nothing when healthy."""
	INTERVALS = ("DayOee", "ShiftOee", "HourOee")
	LEAVES = ("StartCounter", "StartReject", "SecondsElapsed", "StartTime")
	healed = []
	for i in range(1, 8):
		linePath = "%s/Line %s" % (BASE_TAG_FOLDER, i)
		paths = ["%s/Plc/ProductionCounter" % linePath,
		         "%s/Plc/RejectCounter" % linePath,
		         "%s/Config/TargetRate" % linePath,
		         "%s/Schedule/CurrentShiftStartTime" % linePath]
		for iv in INTERVALS:
			for leaf in LEAVES:
				paths.append("%s/%s/%s" % (linePath, iv, leaf))
		paths += ["%s/Schedule/CurrentShift" % linePath, "%s/ShiftOee/CurrentInterval" % linePath]
		values = system.tag.readBlocking(paths)

		rawCount = values[0].value
		rawReject = values[1].value or 0
		targetRate = values[2].value or 15
		shiftStart = values[3].value
		if rawCount is None:
			continue

		now = system.date.now()
		boundaries = {
			"HourOee": system.date.setTime(now, system.date.getHour24(now), 0, 0),
			"DayOee": system.date.setTime(now, 0, 0, 0),
			"ShiftOee": shiftStart}

		writePaths, writeValues = [], []
		for n, iv in enumerate(INTERVALS):
			base = 4 + n * len(LEAVES)
			start = values[base].value
			elapsed = values[base + 2].value or 0
			startTime = values[base + 3].value
			# Most this interval could plausibly have produced; beyond it the anchor is wrong.
			ceiling = targetRate * (max(elapsed, 60) / 60.0) * 3 + 200
			boundary = boundaries.get(iv)

			if boundary is not None and system.date.secondsBetween(boundary, now) < 120:
				# Just begun: the tag's own rollover script is closing the old interval and still needs its figures.
				continue
			if start is None:
				why = "no anchor"
			elif start > rawCount:
				why = "anchor %s above counter %s" % (start, rawCount)
			elif (rawCount - start) > ceiling:
				why = "implies %d units in %ds" % (rawCount - start, elapsed)
			elif startTime is not None and boundary is not None and startTime < boundary:
				why = "missed its rollover (started %s, current interval began %s)" % (
					startTime, boundary)
			else:
				continue

			# Rejects move with production, or Quality drops to zero.
			for leaf, value in (("StartCounter", rawCount),
			                    ("StartReject", rawReject),
			                    ("RunSeconds", 0),
			                    ("DownSeconds", 0),
			                    # Restart at now, not the boundary: elapsed would otherwise exceed run seconds.
			                    ("StartTime", now),
			                    ("TargetRateHistory",
			                     getTargetRateDataset("Default", targetRate))):
				writePaths.append("%s/%s/%s" % (linePath, iv, leaf))
				writeValues.append(value)
			healed.append("Line %s %s: %s" % (i, iv, why))

		if writePaths:
			system.tag.writeBlocking(writePaths, writeValues)

		shift, counted = values[-2].value, values[-1].value
		if shift and shift != counted and shiftStart is not None and system.date.secondsBetween(shiftStart, now) >= 5:
			# What the schedule's own script writes at a change; missed, the next change to an earlier shift goes unnoticed.
			seconds = system.tag.readBlocking(["%s/Schedule/%s/ShiftSeconds" % (linePath, shift)])[0].value
			system.tag.writeBlocking(["%s/ShiftOee/%s" % (linePath, leaf) for leaf in ("CurrentInterval", "PreviousInterval", "Duration")],
			                         [shift, counted, seconds])
			healed.append("Line %s: shift %s had not begun" % (i, shift))

	# An hour or a shift that began with the gateway off has no row yet: the tag scripts open one at a change only.
	openCurrentRows(5)
	if healed and logger:
		logger.info("re-anchored %d interval(s): %s" % (len(healed), "; ".join(healed)))
	return {"healed": len(healed), "detail": healed}
