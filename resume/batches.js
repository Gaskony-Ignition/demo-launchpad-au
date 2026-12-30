module.exports=({all,noBi,POP,css,VO,VK,S,Q,P})=>{
const inScript=(name,to)=>(s)=>{ // replace every handler of the component called name
  const d=JSON.parse(s);const w=(o)=>{if(o.meta.name===name)for(const g of Object.values(o.events||{}))for(const [e,c] of Object.entries(g))for(const x of [].concat(c))if(x.config&&x.config.script)x.config.script=to;(o.children||[]).forEach(w)};w(d.root);return JSON.stringify(d,null,2)};
const pages=(s)=>s.replace(/"page": "([^"]+)"/g,(m,p)=>`"page": "${p==='/'?'/settings':'/'}"`);
const only=(name,f)=>(s)=>{const d=JSON.parse(s);const w=(o)=>{if(o.meta.name===name)Object.assign(o,JSON.parse(f(JSON.stringify(o,null,1))));(o.children||[]).forEach(w)};w(d.root);return JSON.stringify(d,null,2)};
return {
o1:[
 ['OEE',VO+'EmbeddedViews/Header/view.json',pages,'every header control opens the wrong page','oee','header:'],
 ['OEE',VO+'Components/OeeCard/view.json',all('selectedLine = self.view.custom.lineName','selectedLine = \\"Line 1\\"'),'a line card always opens Line 1','oee','a line card'],
 ['OEE',VO+'Components/Notepad/view.json',noBi,'the note is not written to its tag','oee','a note lands'],
 ['OEE',VO+'EmbeddedViews/LineDisplayOptions/view.json',noBi,'the interval, period and dates chosen are not used','oee','realtime interval changes'],
 [0,0,0,'the interval, period and dates chosen are not used','oee','Historical adds up'],
 [0,0,0,'the interval, period and dates chosen are not used','oee','dates picked in'],
 [0,0,0,'the interval, period and dates chosen are not used','oee','realtime intervals and history'],
 ['OEE',VO+'EmbeddedViews/LineSelection/view.json',noBi,'the line chosen is not used','oee','the line dropdown shows'],
],
r1:[
 ['OEE',S+'views/code.py',all('2: (week - 7, week),','2: (week - 6, week),'),'last week starts a day late','oee','each period sets'],
 ['OEE',VO+'EmbeddedViews/LineDisplayOptions/view.json',noBi,'the interval chosen is not used','oee','realtime interval changes'],
 ['KPI',VK+'Components/LineChart/view.json',noBi,'the aggregation chosen is not used','kpi','the trend changes'],
],
o2:[
 ['OEE',Q+'DailyStats/query.sql',all('sum(hour_production_count)','max(hour_production_count)'),'a day shows its best hour, not its total','oee','Line shows the chosen'],
 ['OEE',Q+'HourlyStatsAverage/query.sql',all('sum(hour_production_count)','max(hour_production_count)'),'the summary shows the best hour, not the total','oee','Line Summary adds'],
 ['OEE',VO+'Components/TimePicker/view.json',all('props.value*100','props.value*10'),'the hour typed for a shift is stored wrong','oee','shift schedule popup'],
 ['OEE',S+'views/code.py',all('	system.tag.writeBlocking(tagWritePaths, tagWriteValues)\n		\n	currentShift','	currentShift'),'Set does not write the rate to the line','oee','rates can be added'],
 ['OEE',VO+'Components/ConfigEntry/view.json',noBi,'a multiplier is not written to its tag','oee','multipliers'],
 ['OEE',VO+'EmbeddedViews/Popups/GlobalSettings/view.json',(s)=>noBi(s).replace('launchpad.oee.db()','\\"Examples\\"'),'the target slider changes nothing','oee','target slider'],
 [0,0,0,'the popup names another database','oee','read only'],
 ['OEE',VO+'Views/Settings/view.json',only('Theme',noBi),'the theme chosen is not used','oee','each theme'],
],
k1:[
 ['KPI',VK+'EmbeddedViews/Header/view.json',pages,'every header control opens the wrong page','kpi','header:'],
 ['KPI',VK+'Components/Notepad/view.json',noBi,'the note is not written to its tag','kpi','the pencil unlocks'],
 ['KPI',VK+'Components/Sparkline/view.json',all(POP,'nowhere'),'a tile opens no popup','kpi','each tile opens'],
 [0,0,0,'a sparkline opens no popup','kpi','a gauge, a value'],
 ['KPI',VK+'Components/DailyProduction/view.json',all(POP,'nowhere'),'Daily Production opens no popup','kpi','fits the window'],
 ['KPI',VK+'Components/LineKpi/view.json',noBi,'the line chosen is not used','kpi','the line dropdown'],
 ['KPI',VK+'Components/ProgressBar/view.json',all(POP,'nowhere'),'a power bar opens no popup','kpi','active power bar'],
 ['KPI',VK+'Components/LineChart/view.json',noBi,'the aggregation chosen is not used','kpi','the trend changes'],
],
k2:[
 ['KPI',VK+'Components/BarChart/view.json',noBi,'the interval, period and dates chosen are not used','kpi','the bar chart follows'],
 ['KPI',S+'init/code.py',all('	return "histprov:%s:/drv:%s:%s:/tag:%s"','	return "histprov:%sx:/drv:%s:%s:/tag:%s"'),'the history path names another historian','kpi','Trending'],
 ['KPI',VK+'Views/Alarming/view.json',all('"provider": "launchpad"','"provider": "default"'),'the alarm table asks another tag provider','kpi','Alarming'],
 ['KPI',VK+'Views/Settings/view.json',only('Theme',noBi),'the theme chosen is not used','kpi','each theme'],
],
k3:[ ['KPI',S+'views/code.py',all("tagPath.split(']', 1)[1]","tagPath.replace(tagProvider,'')"),'Point OPC to PDS puts the provider name into the item path','kpi','TagSetup'] ],
d1:[
 ['KPI',VK+'EmbeddedViews/Dashboard/Header/view.json',(s)=>inScript('Initiate','\tpass')(inScript('DashboardSelect','\tpass')(s)),'choosing a dashboard does nothing','dashboard','the dropdown opens'],
 [0,0,0,'Initiate Dashboard does nothing','dashboard','Initiate'],
 ['KPI',VK+'EmbeddedViews/Dashboard/Configuration/Parameter Types/Popups/Icon Picker/view.json',(s)=>inScript('Forward','\tpass')(inScript('Select','\tpass')(s)),'Select does not choose the icon','dashboard','add: every'],
 [0,0,0,'the forward arrow does nothing','dashboard','the icon picker pages'],
 ['KPI',VK+'EmbeddedViews/Dashboard/Configuration/Widget Edit/view.json',inScript('Save','\tpass'),"a widget's settings are not saved",'dashboard','edit: move'],
 ['KPI',VK+'EmbeddedViews/Dashboard/Configuration/Details/view.json',inScript('Cancel','\tsystem.perspective.closeDock("dashboard-details")'),'Cancel keeps what was typed in the details','dashboard','details: Cancel'],
 ['KPI',S+'views/code.py',(s)=>s.replace(/(def confirmationYes\(self, event\):\n\t"""[^\n]*\n)/,'$1\treturn\n'),'Yes deletes nothing','dashboard','delete: No'],
],
s1:[
 ['OEE',P+'stylesheet/stylesheet.css',css,'the rules for a short window are gone','screens','1366x640 OEE'],
 ['KPI',P+'stylesheet/stylesheet.css',css,'the rules for a short window are gone','screens','1366x640 KPI'],
 [0,0,0,'the rules for a short window are gone','screens','sizes between'],
],
s2:[
 ['OEE',VO+'Views/Settings/view.json',all('"text": "Theme"','"text": "7:05 PM"'),'a 12-hour time on the page','screens','1920x1080 OEE'],
 ['KPI',P+'stylesheet/stylesheet.css',(s)=>s+'\n[data-component="ia.display.label"] { min-height: 1300px !important; }\n','labels are taller than the page','screens','1920x1080 KPI'],
],
t1:[
 ['OEE','com.inductiveautomation.webdev/resources/lp_init/config.json',all('"require-auth": true','"require-auth": false'),'the route is open to anybody','setup','OEE route: every action'],
 ['KPI','com.inductiveautomation.webdev/resources/kpi_init/config.json',all('"require-auth": true','"require-auth": false'),'the route is open to anybody','setup','KPI route: every action'],
 ['OEE','com.inductiveautomation.webdev/resources/lp_init/doGet.py',all('_histCoverage(launchpad.setup.HISTORY_DATABASE)','_histCoverage(launchpad.oee.db())'),'diag looks for history in the OEE database','setup','status, stats'],
 ['OEE',Q+'ShiftStats/query.sql',all('sum(shift_reject_count)','max(shift_reject_count) + 1'),'the query and the file store add rejects differently','setup','parity'],
],
t2:[
 ['OEE',S+'oee/code.py',(s)=>s.replace('(1, 2200, 600)','(1, 2300, 600)').replace('(dayStartTime,now)*.95','(dayStartTime,now)*.5').replace('elif start > rawCount:','elif False:').replace('		launchpad.store.deleteAll(launchpad.store.HOUR, tx)\n',''),'the roster is written an hour out','setup','setupShifts'],
 [0,0,0,'the day so far is half filled in','setup','resetDemoTags'],
 [0,0,0,'the self-heal does not see an anchor above the counter','setup','heal restarts'],
 [0,0,0,'the old hours are not removed before seeding','setup','initTables'],
 ['KPI',S+'init/code.py',(s)=>s.replace('oldest <= startMs + stepMs','oldest < 0').replace('WHERE datatype = 0','WHERE datatype = 9'),'a seeded tag is not recognised, and is seeded twice','setup','backfill leaves'],
 [0,0,0,'the repair looks at no tag','setup','repairBackfill'],
 [0,0,0,'the repair looks at no tag','setup','Repair columns and'],
],
t3:[
 ['OEE',S+'setup/code.py',(s)=>s.replace(/(def shiftsEnabled\(\):\n\t"""[^\n]*\n)/,'$1\treturn True\n').replace('ensureTags(force and tags)','ensureTags(False)').replace('				if _read(dest) != text','				if False'),'Check calls a roster that is off ready','setup','OEE Settings: Check'],
 [0,0,0,'Update tags installs nothing','setup','OEE Settings: Update'],
 ['KPI',S+'setup/code.py',(s)=>s.replace(/(def tablesPresent\(\):\n\t"""[^\n]*\n)/,'$1\treturn False\n').replace('ensureTags(force and tags)','ensureTags(False)'),'the tables are not recognised','setup','KPI route: check'],
 [0,0,0,'the tables are not recognised','setup','status and initDashboard'],
 [0,0,0,'Update tags installs nothing','setup','KPI Settings: Update'],
],
t4:[ ['OEE',S+'setup/code.py',(s)=>s.replace(/(def tagsPresent\(\):\n\t"""[^\n]*\n)/,'$1\treturn False\n'),'the tags are not recognised','setup','OEE route: check'] ],
}};
const old=module.exports; module.exports=(h)=>({...old(h),c1:[['KPI',h.VK+'Components/LineChart/view.json',h.all('"enableValueCache": false','"enableValueCache": true'),'the chart reads the value cache','setup','minute ago']]});
const old2=module.exports; module.exports=(h)=>({...old2(h),tc:[['OEE',h.S+'oee/code.py',(s)=>s.split('[1,"Default", "minute", 1, 15 ]').join('[1,"Default", "minute", 1, 45 ]'),'every line counts three times too fast','setup','after that restart']]});
const old3=module.exports; module.exports=(h)=>({...old3(h),
 f1:[['OEE',h.VO+'EmbeddedViews/Popups/GlobalSettings/view.json',h.noBi,'the target slider changes nothing','oee','target slider'],
     ['OEE',h.VO+'EmbeddedViews/Schedule/view.json',h.all('"path": "session.custom.launchpad.oee.selectedLine"','"path": "session.custom.launchpad.oee.lines[0]"'),"the roster popup edits another line than its title names",'oee','shift schedule popup'],
     ['KPI',h.VK+'Components/LineChart/view.json',h.noBi,'the aggregation chosen is not used','kpi','the trend changes']]});
const old4=module.exports; module.exports=(h)=>{const b=old4(h);const tall=(s)=>s+'\n[data-component="ia.display.label"], [data-component="ia.input.button"] { min-height: 1300px !important; }\n';
return {...b,
 h1:[b.o1[0]], h2:[b.k1[0]],
 w1:[['OEE',h.P+'stylesheet/stylesheet.css',tall,'labels and buttons are taller than the page','screens','1366x640 OEE'],[0,0,0,'labels and buttons are taller than the page','screens','1920x1080 OEE'],
     ['KPI',h.P+'stylesheet/stylesheet.css',tall,'labels and buttons are taller than the page','screens','1366x640 KPI'],[0,0,0,'labels and buttons are taller than the page','screens','1920x1080 KPI']]}};
const old5=module.exports; module.exports=(h)=>{const b=old5(h);const w=b.w1;return {...b,tw1:[[...w[0].slice(0,4),'screens','1920x1080 OEE'],[...w[2].slice(0,4),'screens','1366x640 KPI']],
 t9:b.d1.slice(2)}};
const old6=module.exports; module.exports=(h)=>({...old6(h), t10:[['OEE',h.S+'oee/code.py',h.all('	system.util.invokeAsynchronous(watch)','	pass'),'the timer script keeps the rate it read, over the one just set','oee','rates can']]});

const old7=module.exports; module.exports=(h)=>({...old7(h), t11:[['KPI',h.S+'views/code.py',h.all('	        if all([value.getQualityAt(row, col).isGood() for col in range(1, len(names))])]','	        ]'),"a step with no reading is drawn as zero",'kpi','every tile draws']]});
const old8=module.exports; module.exports=(h)=>{const b=old8(h);const css=h.P+'stylesheet/stylesheet.css';const cut=(a,z)=>(s)=>{const i=s.indexOf(a),j=s.indexOf(z,i);return i<0||j<0?s:s.slice(0,i)+s.slice(j)};const R=h.VO+'Views/Rates/view.json';const V=h.S+'views/code.py';
return {...b,
 v1:[['OEE',css,(s)=>s.replace(/\.ia_button--primary\.psc-launchpad[^}]*button-unselected[^}]*\{[^}]*\}\n/g,''),'every button is painted as the chosen one','oee','header: Line View'],[0,0,0,'every button is painted as the chosen one','oee','Historical adds'],[0,0,0,'every button is painted as the chosen one','oee','Line shows']],
 v2:[['KPI',css,(s)=>s.replace(/\.ia_button--primary\.psc-launchpad[^}]*button-unselected[^}]*\{[^}]*\}\n/g,''),'every button is painted as the chosen one','kpi','header: Trending']],
 v3:[['OEE',h.VO+'Views/ProductionSummary/view.json',h.all('"basis": "290px"','"basis": "196px"'),'the line controls have 196 px','screens','1366x640 OEE historical']],
 v4:[['OEE',h.VO+'Views/ProductionSummary/view.json',(s)=>s.replace(/"width": (105|95)/g,'"width": 80'),'the Performance column is 80 px wide','screens','1366x640 OEE historical']],
 v5:[['KPI',css,h.all('	contain: size;\n',''),'a chart may outgrow its room','screens','KPI/dashboard'],['KPI',css,h.all('overflow: visible !important;','overflow: hidden !important;'),'the plot clips its last label','screens','1366x640 KPI/dashboard']],
 v6:[['OEE',css,cut('@container (max-width: 15px)','/* A figure drawn'),'a letter shows whatever the width of its segment','screens','1366x640 OEE historical']],
 v7:[['KPI',h.VK+'Views/Alarming/view.json',h.all('"width": 130','"width": 60'),'the state and name columns are narrow','screens','1366x640 KPI/alarming']],
 v8:[['OEE',V,h.all('	days = system.date.hoursBetween(value.start, value.stop) / 24.0','	return {"Day": "DD/MM", "Shift": "DD/MM HH:mm"}.get(value.interval, "HH:mm")'),'the axis of the past follows the hidden Realtime interval','oee','realtime intervals']],
 v9:[['OEE',V,(s)=>s.replace('	if not name:\n','	if False:\n').replace('getRowCount():\n		form.custom.message = "There','getRowCount() < 0:\n		form.custom.message = "There'),'a blank name and a used name are accepted','oee','rates can']],
 v10:[['OEE',V,h.all('newTargetRate = data["target_rate"]/60.0','newTargetRate = data["target_rate"]/6.0'),'an hourly rate is divided by 6','oee','rates can']],
 v11:[['OEE',R,h.all('Ideal number of units per \\" + {../RateEntry/Interval.props.value}','Ideal number of units per minute\\"'),'the label always says per minute','oee','rates can']],
 v12:[['OEE',V,(s)=>s.replace('	if add:\n		_fillRateForm(self, "", 1, "units", "hour")\n	self.custom.updateMode = False\n	self.custom.addMode = add\n','	self.custom.updateMode = False\n	self.custom.addMode = add\n	if add:\n		from java.lang import Thread\n		Thread.sleep(400)\n		_fillRateForm(self, "", 1, "units", "hour")\n'),'the form is shown before its defaults are in it','oee','as soon as']],
 v13:[['OEE',V,h.all('launchpad.store.EQ, form.custom.editing)])\n	system','launchpad.store.EQ, "Quick 3")])\n	system'),'Yes deletes another rate than the question names','oee','as soon as']],
 v14:[['OEE',h.S+'setup/code.py',h.all('launchpad.oee.setupShifts(launchpad.oee.neverRostered())','launchpad.oee.setupShifts()'),'Setup writes the roster on every line','setup','pressed again']],v15:[['KPI',h.S+'views/code.py',h.all('"var(--kpi-secondary)"]','"var(--kpi-primary)"]'),'both lines of a trend have one colour','kpi','Overview: the trend']],
 }};
