'use strict';
// A pure SVG renderer for numeric, validated analytics points. No DOM access.
const analyticsNumber=value=>Number(value).toLocaleString('de-DE',{maximumFractionDigits:2});
function analyticsDateLabel(date){return new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'}).format(parseDate(date));}
function analyticsChartModel(points,series,phase){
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
  return {
    latest:format(last.value),
    change:points.length<2?'–':(delta>0?'+':'')+format(delta),
    count:points.length,
    svg,
    explanation:phase==='MK'&&unit==='kg'?'Last bei gleicher Wiederholungszahl und RIR (keine 1RM-Schätzung).':'Summe bei gleicher Last, Satzanzahl und Planvorgabe.',
    valuesLabel:'Messwerte anzeigen ('+unit+')',
    values:points.map(point=>({date:point.date,dateLabel:analyticsDateLabel(point.date),value:format(point.value),record:point.personalRecord?'Ja':'–'}))
  };
}
