"""Logic behind the OEE views' script transforms and event handlers."""

from java.util.concurrent.locks import ReentrantLock


def hourlyStatsAverageJson(self, value):
	"""Parse the |~|-delimited binding text and return the hourly stats average as JSON, or None if incomplete."""
	# The expression carries the parameters as text so its references, not this script,
	# make the binding re-evaluate.
	parts = (value or u"").split(u"|~|")
	if len(parts) != 4:
		# A date not yet arrived leaves the expression short: return None, which renders empty,
		# where an exception renders as a red box over the chart.
		return None
	line_name = parts[0]
	tag_folder = parts[1]
	if not parts[2].isdigit():
		return None
	start_time = system.date.fromMillis(long(parts[2]))
	if not parts[3].isdigit():
		return None
	stop_time = system.date.fromMillis(long(parts[3]))
	return launchpad.store.rowsAsJson(launchpad.store.hourlyStatsAverage(line_name, tag_folder, start_time, stop_time))


def oeeCardCurrentRate(self, value):
	"""Return the live units-per-time rate in Realtime, or the first average's target rate in Historical."""
	if value.mode == "Realtime":
		if value.rate.time == "minute":
			time = value.secondsElapsed/60.0
		elif value.rate.time == "hour":
			time = value.secondsElapsed/3600.0
		else:
			time = value.secondsElapsed
			
		return round(value.units/time,2)
		
	else:
		return self.custom.averages[0].target_rate


def oeeCardRate(self, value):
	"""Return the line's rate name, target number and time unit as a dict, with defaults when empty."""
	name = "default"
	if value:
		if value.RateName != None:
			name = value.RateName
		number = value.TargetRate
		time = value.RateTime
		if time == "hour":
			number *= 60
		return {"name": name, "number": number, "time": time}
	else:
		return {"name": "", "number": 0, "time": "minute"}


def oeeCardScheduledOn(self, value):
	"""Return whether the card should show data: history exists, or the line is in a scheduled shift."""
	if value.mode == "Historical":
		if value.averages == None:
			return False
		elif len(value.averages) < 1:
			return False
			
		else:
			return True
	elif value.schedule.CurrentShift > 0 or value.interval == "Day":
		return True
	
	elif value.schedule[1].ShiftEnabled == False and value.schedule[2].ShiftEnabled == False and value.schedule[3].ShiftEnabled == False and value.interval != "Shift":
		return True
	
	else:
		return False


def oeeCardRateText(self, value):
	"""Format the target rate as 'number / unit' with a short unit (hr, min, d)."""
	time = ""
	if value.rate.time == "hour":
		time = "hr"
	elif value.rate.time == "minute":
		time = "min"
	elif value.rate.time == "day":
		time = "d"
	else:
		time = value.rate.time[0]
		
	return str(round(value.rate.number,2)) + " / " + time


def oeeCardCurrentRateText(self, value):
	"""Format the current rate to one decimal as 'value / unit' with a short unit."""
	duration = ""
	if value.rate.time == "hour":
		duration = "hr"
	elif value.rate.time == "minute":
		duration = "min"
	else:
		duration = value.rate.time[0]
	return "%.1f" % value.currentRate + " / " + duration


def oeeCardUnavailableMessage(self, value):
	"""Return 'No History Data' for an empty Historical result, otherwise 'Not Scheduled'."""
	messages = ["Not Scheduled", "No History Data"]
	
	pos = 0
	
	if value.mode == "Historical":
		if value.averages == None:
			pos = 1
		elif len(value.averages) < 1:
			pos = 1
	
	return messages[pos]


def oeeHistoricalStats(self, value):
	"""Build the OEE, A, P and Q stat rows (as 1 minus the loss) for the chart, all 1 when empty."""
	if value:
		stats = [
			{"stat": "OEE", "value": value.oee},
			{"stat": "A", "value": 1-value.availability},
			{"stat": "P", "value": 1-value.performance},
			{"stat": "Q", "value": 1-value.quality}
			]
	else:
		stats = [
			{"stat": "OEE", "value": 1},
			{"stat": "A", "value": 1},
			{"stat": "P", "value": 1},
			{"stat": "Q", "value": 1}
			]
	return stats


def rangeDays(period):
	"""Return (first, end) of a period as day offsets from today, end exclusive; the numbers are the dropdown's values."""
	today = system.date.midnight(system.date.now())
	month = system.date.addDays(today, 1 - system.date.getDayOfMonth(today))
	quarter = system.date.addMonths(month, 0 - system.date.getMonth(today) % 3)
	week = 1 - system.date.getDayOfWeek(today)
	def offset(date):
		return int(round(system.date.hoursBetween(today, date) / 24.0))  # a day is 23 or 25 h when the clocks change
	return {
		0: (-1, 0),                                                          # Yesterday
		1: (week, 1),                                                        # This Week
		2: (week - 7, week),                                                 # Last Week
		3: (offset(month), 1),                                               # This Month
		4: (offset(system.date.addMonths(month, -1)), offset(month)),        # Last Month
		5: (-30, 1),                                                         # Last 30 Days
		6: (offset(quarter), offset(system.date.addMonths(quarter, 3))),     # This Quarter
		7: (offset(system.date.addMonths(quarter, -3)), offset(quarter)),    # Last Quarter
		8: (offset(system.date.addMonths(month, 0 - system.date.getMonth(today))), 1),  # Year To Date
		9: (-365, 1),                                                        # Last 365 Days
	}.get(period, (0, 0))


def _setRange(options, period):
	"""Write a period to `options` as day offsets and as the two dates the page shows."""
	# Both dates from here, not from a change script on rangeDays: that one runs once for each offset written,
	# and the run that saw the old end could finish last.
	start, stop = rangeDays(period)
	today = system.date.midnight(system.date.now())
	options.rangeDays.start = start
	options.rangeDays.stop = stop
	options.customTime.start = system.date.addDays(today, start)
	options.customTime.stop = system.date.addSeconds(system.date.addDays(today, stop), -1)


def lineDisplayOptionsRangeChanged(self, previousValue, currentValue, origin, missedEvents):
	"""Set the session's display range and dates from the period chosen in the dropdown."""
	if currentValue.value != "":
		_setRange(self.session.custom.launchpad.oee.display, currentValue.value)


def lineSelectionOptions(self, value):
	"""Build the line dropdown options, with an '<All Lines>' entry when showAllOption is set."""
	if self.view.params.showAllOption:
		lines = [{"value":"","label":"<All Lines>"}]
		lines.extend( [{"value":lineName,"label":lineName} for lineName in value])
		return lines
	else:
		return [{"value":lineName,"label":lineName} for lineName in value]


def lineSelectionRefreshLines(self, event):
	"""Reload the line names from the base tag folder into the session and select the first."""
	lineFolderPath = launchpad.oee.BASE_TAG_FOLDER
	lines = launchpad.oee.getLineNames(lineFolderPath) 
	self.session.custom.launchpad.oee.lineTagFolder = lineFolderPath
	self.session.custom.launchpad.oee.lines = lines
	self.session.custom.launchpad.oee.selectedLine = ""
	if len(lines)>0:
		self.session.custom.launchpad.oee.selectedLine = lines[0]


def _plain(number):
	"""Return a number as text the way it was typed: 100, not 100.0, and 7.5."""
	return ("%.6f" % (number or 0)).rstrip("0").rstrip(".")


def lineRatesCurrentRateOptions(self, value):
	"""Build the rate dropdown options (name: target uom /interval) from the rates dataset."""
	options = []
	for row in range(value.rowCount):
		option = {
		"value": value.getValueAt(row,"rate_name"),
		"label": "%s: %s %s /%s" %(value.getValueAt(row,"rate_name"), _plain(value.getValueAt(row,"target_rate")), value.getValueAt(row,"uom"), value.getValueAt(row,"interval"))
		}
		options.append(option)
	return options


def lineRatesSetRate(self, event):
	"""Write the selected rate to the line's tags and record the hourly rate change."""
	# From the dropdown now: the parent's selectedData is worked out after a choice, and may still hold the one before.
	chosen = launchpad.store.rateData(self.getSibling("CurrentRate").props.value)
	if not chosen.getRowCount():
		return
	data = system.dataset.toPyDataSet(chosen)[0]
	lineBasePath = self.session.custom.launchpad.oee.lineTagFolder
	tagWritePaths = [self.parent.custom.path, "%s.Tooltip" %(self.parent.custom.path), "%s.EngUnit"%(self.parent.custom.path), self.parent.custom.path.replace("TargetRate", "RateName"), self.parent.custom.path.replace("TargetRate", "RateTime")]
	interval = data["interval"]
	if interval.lower() == "hour":
		newTargetRate = data["target_rate"]/60.0
	else:
		newTargetRate = data["target_rate"]
	tagWriteValues = [newTargetRate, data["rate_name"], data["uom"], data["rate_name"], data["interval"]]
	
	system.tag.writeBlocking(tagWritePaths, tagWriteValues)
		
	currentShift = self.view.custom.currentShift
	lineName = self.view.custom.selectedLine
	hourTimestamp = self.view.custom.currentHourTimestamp
	if currentShift > 0:
		launchpad.oee.recordShiftRateChange(currentShift,  lineName, lineBasePath, newTargetRate, data["rate_name"])
	launchpad.oee.recordHourRateChange(hourTimestamp,  lineName,  lineBasePath, newTargetRate, data["rate_name"])


def reportDisplayOptionsRangeChanged(self, previousValue, currentValue, origin, missedEvents):
	"""Set the session's report range and dates from the period chosen in the dropdown."""
	if currentValue.value != "":
		_setRange(self.session.custom.launchpad.oee.report, currentValue.value)


def timeAxisFormat(self, value):
	"""Return the time axis format that tells the chart's points apart, in the mode it is in."""
	if value.mode == "Realtime":
		return {"Day": "DD/MM", "Shift": "DD/MM HH:mm"}.get(value.interval, "HH:mm")
	# History is hourly whatever interval Realtime was left at, so the length of the range decides.
	days = system.date.hoursBetween(value.start, value.stop) / 24.0
	return "HH:mm" if days <= 1 else "DD/MM HH:mm" if days <= 3 else "DD/MM"


def lineViewOeeSeries(self, value):
	"""Build the OEE trend dataset (A, P, Q, OEE), dropping the in-progress interval in Realtime."""
	pyData = system.dataset.toPyDataSet(value.data)
	headers = ["Timestamp", "Availability", "Performance", "Quality", "OEE"]
	data = []
	# Realtime only: the last row is the in-progress interval and drags the line down;
	# in Historical every row is complete.
	rows = pyData.getRowCount()
	if value.mode == 'Realtime' and rows > 0:
		rows -= 1
	for r in range(rows):
		data.append([pyData.getValueAt(r, "time_stamp"), pyData.getValueAt(r, "oee_a"),
					pyData.getValueAt(r, "oee_p"), pyData.getValueAt(r, "oee_q"),
					pyData.getValueAt(r, "oee")])
	return system.dataset.toDataSet(headers, data)


def lineViewProductionSeries(self, value):
	"""Build the rejects, target and production dataset, dropping the in-progress interval in Realtime."""
	pyData = system.dataset.toPyDataSet(value.data)
	headers = ["Timestamp", "Rejects", "Target", "Production"]
	data = []
	# Realtime only: the last row is the in-progress interval and drags the line down;
	# in Historical every row is complete.
	rows = pyData.getRowCount()
	if value.mode == 'Realtime' and rows > 0:
		rows -= 1
	for r in range(rows):
		data.append([pyData.getValueAt(r, "time_stamp"), pyData.getValueAt(r, "reject_count"),
					pyData.getValueAt(r, "target_rate") * 60, pyData.getValueAt(r, "production_count")])
	return system.dataset.toDataSet(headers, data)


def hourlyStatsJson(self, value):
	"""Parse the |~|-delimited binding text and return the hourly stats, or None if incomplete."""
	# The expression carries the parameters as text so its references, not this script,
	# make the binding re-evaluate.
	parts = (value or u"").split(u"|~|")
	if len(parts) != 4:
		# A date not yet arrived leaves the expression short: return None, which renders empty,
		# where an exception renders as a red box over the chart.
		return None
	line_name = parts[0]
	tag_folder = parts[1]
	if not parts[2].isdigit():
		return None
	start_time = system.date.fromMillis(long(parts[2]))
	if not parts[3].isdigit():
		return None
	stop_time = system.date.fromMillis(long(parts[3]))
	return launchpad.store.hourlyStats(line_name, tag_folder, start_time, stop_time)


def lineViewStats(self, value):
	"""Return OEE, A, P, Q and downtime from the live tags in Realtime or the first average in Historical."""
		
	if value.mode == "Realtime":
		
		a = value.tag["%sOee"%(value.interval)]["A"]
		p = value.tag["%sOee"%(value.interval)]["P"]
		q = value.tag["%sOee"%(value.interval)]["Q"]
		d = value.tag["%sOee"%(value.interval)]["D"]
		oee = value.tag["%sOee"%(value.interval)]["O"]
		data = {"oee":oee, "availability":a, "performance":p, "quality":q, "downtime":d, "currentShift": self.custom.tag.Schedule.CurrentShift}
	else:
		if self.custom.avgData == None:
			data = {}
		elif len(self.custom.avgData) >= 1:
			a =  self.custom.avgData[0].oee_a
			oee = self.custom.avgData[0].oee
			p = self.custom.avgData[0].oee_p
			q = self.custom.avgData[0].oee_q
			d = self.custom.avgData[0].downtime
			data = {"oee":oee, "availability":a, "performance":p, "quality":q, "downtime":d, "currentShift":0}
		else:
			data = {}
		
	

	
	return data


def lineViewTopProduction(self, value):
	"""Parse the |~|-delimited binding text and return the top production hours, or None if incomplete."""
	# The expression carries the parameters as text so its references, not this script,
	# make the binding re-evaluate.
	parts = (value or u"").split(u"|~|")
	if len(parts) != 3:
		# A date not yet arrived leaves the expression short: return None, which renders empty,
		# where an exception renders as a red box over the chart.
		return None
	lineName = parts[0]
	if not parts[1].isdigit():
		return None
	startTime = system.date.fromMillis(long(parts[1]))
	if not parts[2].isdigit():
		return None
	endTime = system.date.fromMillis(long(parts[2]))
	return launchpad.store.topProduction(lineName, startTime, endTime)


def _tidy(number):
	"""Return a number for a label: at most two decimals, and a whole one as a whole number."""
	number = round(number or 0, 2)
	return int(number) if number == int(number) else number


def lineViewLargeProductionInstances(self, value):
	"""Build up to 7 repeater instances (label, production, target) from the top production rows."""
	pyData = system.dataset.toPyDataSet(value)
	instances = []
	
	
	
	for r in range(7):
		if r < pyData.getRowCount():
			startDate = pyData.getValueAt(r, "hour_timestamp")
			label = system.date.format(startDate, "dd/MM/yyyy HH:mm")
		
			instances.append({
			"instanceStyle": {
				"classes": ""
			},
			"instancePosition": {},
			"production": _tidy(pyData.getValueAt(r, "hour_production_count")),
			"label": label,
			"target": _tidy(pyData.getValueAt(r, "target_hour"))
			})
		
	return instances


def lineViewSmallProductionInstances(self, value):
	"""Build up to 8 repeater instances (label, production, target) from the top production rows."""
	pyData = system.dataset.toPyDataSet(value)
	instances = []
	
	
	
	for r in range(8):
		if r < pyData.getRowCount():
			startDate = pyData.getValueAt(r, "hour_timestamp")
			label = system.date.format(startDate, "dd/MM/yyyy HH:mm")
		
			instances.append({
			"instanceStyle": {
				"classes": ""
			},
			"instancePosition": {},
			"production": _tidy(pyData.getValueAt(r, "hour_production_count")),
			"label": label,
			"target": _tidy(pyData.getValueAt(r, "target_hour"))
			})
		
	return instances


def oeeValuesAddTargetProduction(self, value):
	"""Add a TargetProd column: minutes running times the rate value for each row."""
	

	pt = []
	for row in range(value.rowCount):
		runTime = value.getValueAt(row,"SecondsRunning") /60.0
		pt.append(runTime*value.getValueAt(row,"RateValue"))
	

	value= system.dataset.addColumn(value,   pt, "TargetProd", float)
	return value


def overviewDowntimeBars(self, value):
	"""Build bar instances per line with downtime as a fraction of elapsed minutes."""
	instances = []
	for row in value:
		instance = {
		"format": "#0.0%",
		"high": 1,
		"low": 0,
		"title": row.line_name,
		"units": "",
		"value": row.down_minutes/row.minutes_elapsed
		
		}
		instances.append(instance)

	return instances


def overviewOeeBars(self, value):
	"""Build bar instances per line with its OEE value."""
	instances = []
	for row in value:
		instance = {
		"format": "#0.0%",
		"high": 1,
		"low": 0,
		"title": row.line_name,
		"units": "",
		"value": row.oee
		}
		instances.append(instance)

	return instances


def greyOutWhenEmptyStyle(self, value):
	"""Return a greyed-out, non-interactive style when the value is empty, otherwise an empty style."""
	if value == '':
		return {
			"filter": "contrast(0) brightness(0.26)",
			"pointer-events": "none"
		}
	else:
		return {}


def overviewLargeOeeBarParams(self, value):
	"""Build the OEE bars' params: tag property in Realtime, supplied instances in Historical."""
	if value["mode"] == "Realtime":
		params ={
		"folderPath": value["folderPath"],
		"title": "OEE",
		"property": "%sOee/O" %(value["interval"])
		}
	else:
		params = {"title": "OEE", "instances":value["instances"]}
	return params


def overviewLargeDowntimeBarParams(self, value):
	"""Build the downtime bars' params: tag property in Realtime, supplied instances in Historical."""
	if value["mode"] == "Realtime":
		params ={
		"folderPath": value["folderPath"],
		"title": "Downtime",
		"property": "%sOee/D" %(value["interval"])
		}
	else:
		params = {"title": "Downtime", "instances":value["instances"] }
	return params


def overviewLineInstances(self, value):
	"""Build a repeater instance per line with its tag path, interval, mode and time range."""
	instances = []
	
	for item in value.oeeConfig.lines:
		instances.append({
		"instanceStyle": {
			"classes": ""
		},
		"instancePosition": {},
		"path": value.oeeConfig.lineTagFolder + "/" + item,
		"interval": value.interval,
		"mode": value.mode,
		"startTime": value.startTime,
		"stopTime": value.stopTime
		})
		
	return instances


def overviewSmallOeeBarParams(self, value):
	"""Build the untitled OEE bars' params: tag property in Realtime, supplied instances in Historical."""
	if value["mode"] == "Realtime":
		params ={
		"folderPath": value["folderPath"],
		"title": "",
		"property": "%sOee/O" %(value["interval"])
		}
	else:
		params = {"title": "", "instances":value["instances"]}
	return params


def overviewSmallDowntimeBarParams(self, value):
	"""Build the untitled downtime bars' params: tag property in Realtime, supplied instances in Historical."""
	if value["mode"] == "Realtime":
		params ={
		"folderPath": value["folderPath"],
		"title": "",
		"property": "%sOee/D" %(value["interval"])
		}
	else:
		params = {"title": "", "instances":value["instances"] }
	return params


def productionSummaryDailyStats(self, value):
	"""Parse the |~|-delimited binding text and return the daily stats, or None if incomplete."""
	# The expression carries the parameters as text so its references, not this script,
	# make the binding re-evaluate.
	parts = (value or u"").split(u"|~|")
	if len(parts) != 4:
		# A date not yet arrived leaves the expression short: return None, which renders empty,
		# where an exception renders as a red box over the chart.
		return None
	line_name = parts[0]
	tag_folder = parts[1]
	if not parts[2].isdigit():
		return None
	start_time = system.date.fromMillis(long(parts[2]))
	if not parts[3].isdigit():
		return None
	stop_time = system.date.fromMillis(long(parts[3]))
	return launchpad.store.dailyStats(line_name, tag_folder, start_time, stop_time)


def productionSummaryShiftStats(self, value):
	"""Parse the |~|-delimited binding text and return the shift stats, or None if incomplete."""
	# The expression carries the parameters as text so its references, not this script,
	# make the binding re-evaluate.
	parts = (value or u"").split(u"|~|")
	if len(parts) != 4:
		# A date not yet arrived leaves the expression short: return None, which renders empty,
		# where an exception renders as a red box over the chart.
		return None
	line_name = parts[0]
	tag_folder = parts[1]
	if not parts[2].isdigit():
		return None
	start_time = system.date.fromMillis(long(parts[2]))
	if not parts[3].isdigit():
		return None
	stop_time = system.date.fromMillis(long(parts[3]))
	return launchpad.store.shiftStats(line_name, tag_folder, start_time, stop_time)


def productionSummaryHourlyAverage(self, value):
	"""Parse the |~|-delimited binding text and return the hourly stats average, or None if incomplete."""
	# The expression carries the parameters as text so its references, not this script,
	# make the binding re-evaluate.
	parts = (value or u"").split(u"|~|")
	if len(parts) != 4:
		# A date not yet arrived leaves the expression short: return None, which renders empty,
		# where an exception renders as a red box over the chart.
		return None
	line_name = parts[0]
	tag_folder = parts[1]
	if not parts[2].isdigit():
		return None
	start_time = system.date.fromMillis(long(parts[2]))
	if not parts[3].isdigit():
		return None
	stop_time = system.date.fromMillis(long(parts[3]))
	return launchpad.store.hourlyStatsAverage(line_name, tag_folder, start_time, stop_time)


def _fillRateForm(form, name, rate, unit, interval):
	"""Put values in the rate form's fields and clear its message."""
	# Written before the form is shown, not bound: a default that arrives after the form does lands on what was typed.
	entry = form.getChild("RateEntry")
	form.getChild("NameEntry").getChild("TextEntry").props.text = name
	entry.getChild("RateValue").props.value = rate
	entry.getChild("UnitsEntry").props.text = unit
	entry.getChild("Interval").props.value = interval
	form.custom.message = ""


def ratesSetAddEditMode(self, payload):
	"""Open the form for a new rate when the payload's mode is add; otherwise close it."""
	add = payload["mode"] == "add"
	if add:
		_fillRateForm(self, "", 1, "units", "hour")
	self.custom.updateMode = False
	self.custom.addMode = add


# Ignition runs the scripts of two components at the same time, and two quick clicks can reach it together.
_RATE_FORM = ReentrantLock()


def _closeRateForm(form, name):
	"""Close the rate form if it is still on that rate (None: on a new one), and not on one clicked since."""
	if form.custom.updateMode and form.custom.editing != name:
		return
	form.custom.addMode = False
	form.custom.updateMode = False


def ratesCancel(self, event):
	"""Close the rate form without saving, and read the list again."""
	form = self.parent.parent
	system.perspective.sendMessage("launchpadOeeRefreshRatesTable", scope="page")
	system.perspective.sendMessage("launchpadOeeTableReset", scope="page")
	form.custom.addMode = False
	form.custom.updateMode = False


def ratesClicked(self, event):
	"""Open the form on the rate that was clicked."""
	from java.lang import Thread
	# A Save or a Delete pressed just before may start in this same moment, and is about the rate the form is on now.
	Thread.sleep(100)
	_RATE_FORM.lock()
	try:
		# By the click and its name, not by the table's selection: that is a place in the list, and when the list is read
		# again after a change it reports whichever rate stands there now.
		rows = launchpad.store.rateData(event.value["rate_name"])
		form = self.parent.getChild("AddEdit")
		if not rows.getRowCount():
			# Deleted a moment ago, and still in the list that was clicked.
			system.perspective.sendMessage("launchpadOeeRefreshRatesTable", scope="page")
			return
		form.getChild("Actions").custom.deleteMode = False
		form.custom.editing = rows.getValueAt(0, "rate_name")
		_fillRateForm(form, *[rows.getValueAt(0, column) for column in ("rate_name", "target_rate", "uom", "interval")])
		form.custom.addMode = False
		form.custom.updateMode = True
	finally:
		_RATE_FORM.unlock()


def ratesSave(self, event):
	"""Insert or update the rate record from the form, then refresh the rates table and rates; say why if it is refused."""
	_RATE_FORM.lock()
	try:
		form = self.parent.parent
		entry = form.getChild("RateEntry")
		name = (form.getChild("NameEntry").getChild("TextEntry").props.text or "").strip()
		rate = entry.getChild("RateValue").props.value
		editing = form.custom.editing if form.custom.updateMode else None
		if not name:
			form.custom.message = "Give the rate a name."
			return
		if name != editing and launchpad.store.rateData(name).getRowCount():
			form.custom.message = "There is already a rate called %s." % name
			return
		if not rate or rate <= 0:
			form.custom.message = "The rate has to be above 0."
			return
		values = [name, entry.getChild("UnitsEntry").props.text, rate, entry.getChild("Interval").props.value]
		if editing is not None:
			launchpad.store.update(launchpad.store.RATE, [("rate_name", launchpad.store.EQ, editing)],
				launchpad.store.RATE_COLUMNS, values)
		else:
			launchpad.store.insert(launchpad.store.RATE, launchpad.store.RATE_COLUMNS, values)
		system.perspective.sendMessage("launchpadOeeTableReset", scope="page")
		_closeRateForm(form, editing)
		system.perspective.sendMessage("launchpadOeeRefreshRatesTable", scope="page")	
		system.perspective.sendMessage("launchpadOeeRefreshRates", scope="page")
	finally:
		_RATE_FORM.unlock()


def ratesAskDelete(self, event):
	"""Ask whether to delete the rate the form is on, and remember which one the question is about."""
	actions = self.parent
	actions.custom.deleting = actions.parent.custom.editing
	actions.custom.deleteMode = True


def ratesDelete(self, event):
	"""Delete the rate the question named, refresh the rates, and reset the table and the form."""
	_RATE_FORM.lock()
	try:
		form = self.parent.parent.parent
		name = form.getChild("Actions").custom.deleting
		launchpad.store.delete(launchpad.store.RATE, [("rate_name", launchpad.store.EQ, name)])
		system.perspective.sendMessage("launchpadOeeRefreshRatesTable", scope="page")
		system.perspective.sendMessage("launchpadOeeRefreshRates", scope="page")
		form.getChild("Actions").custom.deleteMode = False
		system.perspective.sendMessage("launchpadOeeTableReset", scope="page")
		_closeRateForm(form, name)
	finally:
		_RATE_FORM.unlock()


def settingsRunSetup(self, event):
	"""Run Setup on a worker thread, streaming its transcript into view.custom.setupResult."""
	# Worker thread: a bare gateway takes up to a minute and a synchronous click freezes the button.
	view = self.view
	view.custom.setupResult = "starting..."
	def build():
		def progress(message):
			view.custom.setupResult = message
		report = launchpad.setup.run(progress=progress)
		view.custom.setupResult = report.get("detail") or \
			launchpad.setup.detail(report)
	system.util.invokeAsynchronous(build)


def settingsCheckSetup(self, event):
	"""Check what Setup has and has not put in place, without changing anything, and show the result."""
	view = self.view
	view.custom.setupResult = "checking..."
	def look():
		view.custom.setupResult = launchpad.setup.detail(
			launchpad.setup.check())
	system.util.invokeAsynchronous(look)


def settingsUpdateTags(self, event):
	"""Reinstall the tag definitions on a worker thread and tell the user to restart the gateway."""
	# Reinstalling over a live subscription leaves the old definition's script running
	# until the gateway restarts.
	view = self.view
	view.custom.setupResult = "updating the tag definitions..."
	def build():
		def progress(message):
			view.custom.setupResult = message
		report = launchpad.setup.run(progress=progress, force=True, tags=True)
		view.custom.setupResult = launchpad.setup.detail(report)
	system.util.invokeAsynchronous(build)
