def doPost(request, session):
	"""Answer one test question: read, write or copy tags, run a SQL statement, count history, close sessions, or scan."""
	ask = request["postData"]
	try:
		if "read" in ask:
			vals = system.tag.readBlocking(ask["read"])
			out = [{"value": _plain(v.value), "good": v.quality.isGood()} for v in vals]
		elif "write" in ask:
			out = [str(q) for q in system.tag.writeBlocking(list(ask["write"].keys()), list(ask["write"].values()))]
		elif "copy" in ask:
			out = str(system.tag.writeBlocking(ask["copy"][1:], [system.tag.readBlocking(ask["copy"][:1])[0].value])[0])
		elif "sql" in ask:
			ds = system.db.runPrepQuery(ask["sql"], ask.get("args", []), database=ask["db"])
			out = [[_plain(c) for c in row] for row in ds]
		elif "update" in ask:
			out = system.db.runPrepUpdate(ask["update"], ask.get("args", []), database=ask["db"])
		elif "historyRows" in ask:
			now = system.date.now()
			start = system.date.fromMillis(ask["from"]) if "from" in ask else system.date.addHours(now, -ask["hours"])
			# Counted up to "to" and asked up to now, unless "alone": a range that ends before the tag was made can find nothing.
			end = system.date.fromMillis(ask["to"]) if ask.get("alone") else now
			rows = system.tag.queryTagHistory(paths=[ask["historyRows"]], startDate=start, endDate=end, returnSize=-1)
			out = len([r for r in range(rows.getRowCount()) if start.getTime() <= rows.getValueAt(r, 0).getTime() <= ask.get("to", now.getTime())])
		elif "alarms" in ask:
			out = [[str(a.getSource()), str(a.getState()), str(a.getId())] for a in system.alarm.queryStatus(provider=[ask["alarms"]])]
		elif "closeSessions" in ask:
			from java.lang import IllegalArgumentException
			for s in system.perspective.getSessionInfo():
				try:
					system.perspective.closeSession("", s["id"])
				except IllegalArgumentException:
					pass  # it ended on its own meanwhile
			out = len(system.perspective.getSessionInfo())
		elif "scan" in ask:
			from com.inductiveautomation.ignition.gateway import IgnitionGateway
			if ask["scan"] == "config":
				IgnitionGateway.get().getConfigurationManager().requestScan()
			else:
				system.project.requestScan()
			out = True
		return {"json": {"ok": True, "out": out}}
	except:
		import traceback
		return {"json": {"ok": False, "error": traceback.format_exc()}}


def _plain(value):
	"""A tag or column value as JSON can carry it: a date as epoch milliseconds, a dataset as rows."""
	if hasattr(value, "getTime"):
		return value.getTime()
	if hasattr(value, "getRowCount"):
		return [[_plain(value.getValueAt(r, c)) for c in range(value.getColumnCount())] for r in range(value.getRowCount())]
	return value
