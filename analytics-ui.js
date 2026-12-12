'use strict';
let analyticsView={records:[],catalog:[],series:[],defaults:[]};
const analyticsNumber=value=>Number(value).toLocaleString('de-DE',{maximumFractionDigits:2});
function analyticsOptions(element,options,preferred=element.value){
  element.replaceChildren(...options.map(({value,label})=>new Option(label,value)));
  if(options.some(option=>option.value===preferred))element.value=preferred;
  element.disabled=!options.length;
}
function analyticsPeriod(){
  const today=dateKey(new Date()),month=monthKey(selectedMonth),lastDay=dateKey(new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+1,0));
  const end=lastDay<today?lastDay:today;
  const start=dateKey(new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()-Number(byId('analytics-range').value)+1,1));
  const weekStart=parseDate(end);weekStart.setDate(weekStart.getDate()-6);
  return {start,end,monthStart:month+'-01',weekStart:dateKey(weekStart),future:month>today.slice(0,7)};
}
function analyticsDateLabel(date){return new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'}).format(parseDate(date));}
function initializeAnalytics(){
  analyticsOptions(byId('analytics-phase'),TRAINING_PLAN.phases.map(phase=>({value:phase.id,label:phase.name})), 'MK');
  for(const id of ['analytics-exercise','analytics-phase','analytics-range'])byId(id).addEventListener('change',renderAnalyticsPerformance);
  byId('analytics-protocol').addEventListener('change',renderAnalyticsChart);
  byId('analytics-muscle-open').addEventListener('click',()=>{renderMuscleEditor();openManagedDialog(byId('analytics-muscle-editor'));});
  byId('analytics-muscle-close').addEventListener('click',()=>byId('analytics-muscle-editor').close());
  byId('analytics-muscle-editor').querySelector('form').addEventListener('submit',event=>event.preventDefault());
  byId('analytics-muscle-exercise').addEventListener('change',renderMuscleEditor);
  byId('analytics-muscle-save').addEventListener('click',()=>{
    const key=byId('analytics-muscle-exercise').value;if(!key)return;
    const primary=[],secondary=[];
    for(const select of byId('analytics-muscle-fields').querySelectorAll('select')){if(select.value==='primary')primary.push(select.dataset.muscle);if(select.value==='secondary')secondary.push(select.dataset.muscle);}
    const item=analyticsView.catalog.find(exercise=>exercise.key===key);if(!item)return;state.settings.muscleAssignments[catalogMuscleKey(item.exercise,item.variant)]={primary,secondary};persistState();renderAnalyticsMuscles();renderMuscleEditor();byId('analytics-muscle-editor').close();
  });
  byId('analytics-muscle-reset').addEventListener('click',()=>{const key=byId('analytics-muscle-exercise').value,item=analyticsView.catalog.find(exercise=>exercise.key===key);if(!item)return;delete state.settings.muscleAssignments[catalogMuscleKey(item.exercise,item.variant)];delete state.settings.muscleAssignments[key];persistState();renderAnalyticsMuscles();renderMuscleEditor();});
}
function renderAnalytics(){
  const history=completedSessions();
  const plans=TRAINING_PLAN.splits.flatMap(split=>TRAINING_PLAN.phases.flatMap(phase=>getExercises(split.id,phase.id).map(exercise=>({splitId:split.id,phaseId:phase.id,exercise}))));
  analyticsView.records=analyticsRecords(history);
  analyticsView.defaults=TRAINING_PLAN.splits.flatMap(split=>split.exercises);
  analyticsView.catalog=analyticsCatalog(analyticsView.records,plans);
  const options=analyticsView.catalog.map(item=>({value:item.key,label:`${item.name} · ${getSplit(item.splitId).name}`}));
  analyticsOptions(byId('analytics-exercise'),options,byId('analytics-exercise').value||analyticsView.records.at(-1)?.key);
  analyticsOptions(byId('analytics-muscle-exercise'),options);
  renderAnalyticsPerformance();renderAnalyticsFrequency(history);renderAnalyticsMuscles();renderMuscleEditor();
}
function renderAnalyticsPerformance(){
  const phase=byId('analytics-phase').value,key=byId('analytics-exercise').value;
  analyticsView.series=analyticsSeries(analyticsView.records,key,phase);
  const period=analyticsPeriod();
  const visibleSeries=analyticsView.series.filter(series=>series.points.some(point=>point.date>=period.start&&point.date<=period.end)&&!period.future);
  analyticsOptions(byId('analytics-protocol'),visibleSeries.map(series=>({value:series.key,label:series.label})));
  byId('analytics-protocol-label').hidden=!visibleSeries.length;
  renderAnalyticsChart();
}
function renderAnalyticsChart(){
  const target=byId('analytics-performance'),period=analyticsPeriod();
  const series=analyticsView.series.find(item=>item.key===byId('analytics-protocol').value);
  const points=series&&!period.future?series.points.filter(point=>point.date>=period.start&&point.date<=period.end):[];
  const exerciseKey=byId('analytics-exercise').value,phase=byId('analytics-phase').value;
  const selectedRecords=analyticsView.records.filter(record=>record.key===exerciseKey&&record.phaseId===phase);
  if(!points.length){const explosive=phase==='EK'&&(selectedRecords.some(analyticsExplosive)||analyticsView.catalog.some(item=>item.key===exerciseKey&&analyticsExplosive({...item,phaseId:phase})));
    target.innerHTML=`<div class="analytics-empty"><strong>${explosive?'Explosivkraft ist nicht aus Wiederholungen messbar.':'Noch keine vergleichbaren Werte.'}</strong><p class="small muted">${explosive?'Für eine echte Leistungsentwicklung fehlen Messwerte zur Geschwindigkeit oder Bewegungshöhe.':'MK benötigt Last und RIR pro Satz; andere Vergleiche vollständige Arbeitssätze mit einheitlicher Last. Wähle ggf. einen anderen Zeitraum.'}</p></div>`;return;}
  const first=points[0],last=points.at(-1),delta=last.value-first.value,unit=series.unit;
  const format=value=>`${analyticsNumber(value)} ${unit}`;
  const values=points.map(point=>point.value),max=Math.max(...values),min=Math.min(...values);
  const roughStep=Math.max((max-min)/4,max*.02,unit==='kg'?.25:1),magnitude=10**Math.floor(Math.log10(roughStep));
  const step=([1,2,2.5,5,10].find(factor=>factor*magnitude>=roughStep)??10)*magnitude;
  const lower=Math.max(0,Math.floor(min/step)*step-(min%step===0&&min>0?step:0)),upper=Math.max(lower+step*4,Math.ceil(max/step)*step+(max%step===0?step:0));
  const width=640,height=235,left=54,right=16,top=18,bottom=37;
  const timestamps=points.map(point=>parseDate(point.date).getTime()),span=timestamps.at(-1)-timestamps[0];
  const x=index=>span?left+(timestamps[index]-timestamps[0])/span*(width-left-right):(width+left-right)/2;
  const y=value=>top+(upper-value)/(upper-lower)*(height-top-bottom);
  const tickIndexes=[...new Set([0,Math.floor((points.length-1)/2),points.length-1])];
  const ticks=Array.from({length:Math.round((upper-lower)/step)+1},(_,index)=>lower+step*index);
  const svg=`<svg class="analytics-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Leistungsentwicklung, ${escapeHtml(format(first.value))} bis ${escapeHtml(format(last.value))}">${ticks.map(value=>`<line x1="${left}" x2="${width-right}" y1="${y(value)}" y2="${y(value)}" class="chart-gridline"/><text x="${left-7}" y="${y(value)+4}" text-anchor="end">${analyticsNumber(value)}</text>`).join('')}<polyline class="chart-series" points="${points.map((point,index)=>`${x(index)},${y(point.value)}`).join(' ')}"/>${points.map((point,index)=>`<circle class="${point.personalRecord?'chart-record':'chart-point'}" cx="${x(index)}" cy="${y(point.value)}" r="${point.personalRecord?5:3.5}"><title>${analyticsDateLabel(point.date)}: ${format(point.value)}${point.personalRecord?' · Rekord':''}</title></circle>`).join('')}${tickIndexes.map(index=>`<text x="${x(index)}" y="${height-10}" text-anchor="${points.length===1?'middle':index===0?'start':index===points.length-1?'end':'middle'}">${analyticsDateLabel(points[index].date)}</text>`).join('')}</svg>`;
  target.innerHTML=`<div class="analytics-stats"><div><span class="small muted">Letzter Wert</span><strong>${format(last.value)}</strong></div><div><span class="small muted">Veränderung im Zeitraum</span><strong>${points.length<2?'–':(delta>0?'+':'')+format(delta)}</strong></div><div><span class="small muted">Vergleichbare Einheiten</span><strong>${points.length}</strong></div></div>${svg}<p class="small muted">◉ Umrandeter Punkt = neuer dokumentierter Rekord derselben Vergleichsbasis, auch gegenüber älteren Einheiten. ${phase==='MK'&&unit==='kg'?'Last bei gleicher Wiederholungszahl und RIR (keine 1RM-Schätzung).':'Summe bei gleicher Last, Satzanzahl und Planvorgabe.'} Tatsächliche Technik, Körpergewicht und Pausendauer werden nicht gemessen.</p><details class="analytics-values"><summary>Messwerte anzeigen (${unit})</summary><table class="data-table"><thead><tr><th>Datum</th><th>Wert</th><th>Rekord</th></tr></thead><tbody>${points.map(point=>`<tr><td>${analyticsDateLabel(point.date)}</td><td>${format(point.value)}</td><td>${point.personalRecord?'Ja':'–'}</td></tr>`).join('')}</tbody></table></details>`;
}
function renderAnalyticsFrequency(history){
  const period=analyticsPeriod(),counts=analyticsFrequency(history,period.monthStart,period.end,TRAINING_PLAN.splits);
  byId('analytics-frequency-period').textContent=MONTH_FORMATTER.format(selectedMonth)+' · nur abgeschlossene Einheiten';
  byId('analytics-frequency').innerHTML=counts.map(item=>`<div class="analytics-frequency-row"><div><strong>${item.name}</strong><span>${item.count} / ${item.goal}</span></div><progress max="${item.goal}" value="${Math.min(item.goal,item.count)}" aria-label="${item.name}: ${item.count} von ${item.goal}"></progress></div>`).join('');
}
function renderAnalyticsMuscles(){
  const period=analyticsPeriod(),data=analyticsMuscleVolume(analyticsView.records,period.future?'9999-12-31':period.weekStart,period.end,state.settings.muscleAssignments,analyticsView.defaults);
  byId('analytics-muscle-period').textContent=period.future?'Zukünftiger Monat – keine Messwerte.':`${analyticsDateLabel(period.weekStart)} – ${analyticsDateLabel(period.end)} · ${data.totalSets} dokumentierte Arbeitssätze`;
  const max=Math.max(1,...data.muscles.flatMap(muscle=>[muscle.primary,muscle.secondary]));
  byId('analytics-muscles').innerHTML=`<p class="small muted muscle-legend"><span>■ Hauptbeanspruchung</span><span>□ Nebenbeanspruchung</span></p>${data.muscles.map(muscle=>`<div class="muscle-row"><span>${muscle.name}</span><div class="muscle-bars" aria-hidden="true"><i style="width:${muscle.primary/max*100}%"></i><i style="width:${muscle.secondary/max*100}%"></i></div><span class="muscle-count" aria-label="${muscle.primary} Haupt- und ${muscle.secondary} Nebensätze">${muscle.primary} / ${muscle.secondary}</span></div>`).join('')}<p class="small muted">Ein Satz kann mehrere Muskeln beanspruchen. Das sind geschätzte Übungszuordnungen, keine Messung der Ermüdung und keine Volumenzielwerte.</p>${data.unknown.length?`<p class="small muted">Nicht zugeordnet: ${data.unknown.map(item=>`${escapeHtml(item.name)} (${item.count})`).join(', ')}.</p>`:''}`;
}
function renderMuscleEditor(){
  const item=analyticsView.catalog.find(exercise=>exercise.key===byId('analytics-muscle-exercise').value);
  const target=byId('analytics-muscle-fields');if(!item){target.replaceChildren();return;}
  const assignment=analyticsMuscleAssignment(item,state.settings.muscleAssignments,analyticsView.defaults)??{primary:[],secondary:[]};
  target.innerHTML=MUSCLE_GROUPS.map(muscle=>`<label class="muscle-editor-row"><span>${muscle}</span><select data-muscle="${muscle}"><option value="none">Nicht zugeordnet</option><option value="primary" ${assignment.primary.includes(muscle)?'selected':''}>Hauptmuskel</option><option value="secondary" ${assignment.secondary.includes(muscle)?'selected':''}>Nebenmuskel</option></select></label>`).join('');
}
