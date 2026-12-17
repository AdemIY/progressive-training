'use strict';
// Pure chart geometry and labels; no DOM or HTML generation.
const analyticsNumber=value=>Number(value).toLocaleString('de-DE',{maximumFractionDigits:2});
function analyticsDateLabel(date){return new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'}).format(parseDate(date));}
function documentedLimitations(points) {
  const reasons = [];
  for (const [field, reason] of [['missingLoad', 'fehlt die Gewichtsangabe'], ['mixedLoad', 'wechselt die Last zwischen den Plansätzen'], ['missingReserve', 'fehlt die Reserve (RIR)']]) {
    const count = points.filter(point => point[field]).length;
    if (count) reasons.push('Bei ' + (count === 1 ? 'einer Einheit' : count + ' Einheiten') + ' ' + reason + '.');
  }
  return reasons.join(' ');
}

function documentedLoadLabel(point) {
  const load = point.missingLoad ? 'Gewicht fehlt' : point.mixedLoad ? 'Last wechselt' : analyticsNumber(point.load) + ' kg';
  return load + (point.missingReserve ? ' · RIR fehlt' : '');
}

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
  const graph={
    viewBox:'0 0 '+width+' '+height,
    documented: Boolean(series.documented),
    label:(series.documented ? 'Protokoll der Plansätze, eingeschränkt vergleichbar, ' : 'Leistungsentwicklung, ')+format(first.value)+' bis '+format(last.value),
    gridlines:ticks.map(value=>({value,x1:left,x2:width-right,y:y(value),textX:left-7,textY:y(value)+4,label:analyticsNumber(value)})),
    polyline:points.map((point,index)=>x(index)+','+y(point.value)).join(' '),
    points:points.map((point,index)=>({key:point.date,cx:x(index),cy:y(point.value),radius:point.personalRecord?5:3.5,className:point.personalRecord?'chart-record':'chart-point',title:analyticsDateLabel(point.date)+': '+format(point.value)+(point.personalRecord?' · Rekord':'')})),
    dates:tickIndexes.map(index=>({key:points[index].date,x:x(index),y:height-10,anchor:points.length===1?'middle':index===0?'start':index===points.length-1?'end':'middle',label:analyticsDateLabel(points[index].date)}))
  };
  if (series.documented) {
    return {
      graph, documented: true, warning: documentedLimitations(points),
      latest: format(last.value), latestLabel: 'Plansätze zuletzt',
      secondary: format(last.overall), secondaryLabel: 'Gesamt zuletzt',
      count: points.length, countLabel: 'Einheiten',
      explanation: 'Die Kurve zeigt die Summe der Plansätze. Die Gesamtsumme enthält auch Zusatzsätze. Aus diesem Protokoll berechnet die App keine Rekorde.',
      valuesLabel: 'Sätze und Last anzeigen',
      valueLabel: 'Plan', detailLabel: 'Gesamt',
      values: points.map(point => ({
        date: point.date, dateLabel: analyticsDateLabel(point.date), note: documentedLoadLabel(point),
        value: format(point.value), detail: format(point.overall)
      }))
    };
  }
  return {
    documented: false, warning: '',
    latestLabel: 'Letzter Wert', secondaryLabel: 'Veränderung im Zeitraum', countLabel: 'Vergleichbare Einheiten',
    valueLabel: 'Wert', detailLabel: 'Rekord',
    latest:format(last.value),
    secondary:points.length<2?'–':(delta>0?'+':'')+format(delta),
    count:points.length,
    graph,
    explanation:phase==='MK'&&unit==='kg'?'Höchste Last eines Plansatzes bei gleicher Wiederholungszahl und gleichem RIR (keine 1RM-Schätzung).':'Summe der Plansätze bei gleicher Last und Vorgabe. Zusatzsätze zählen separat zum Volumen.',
    valuesLabel:'Messwerte anzeigen ('+unit+')',
    values:points.map(point=>({date:point.date,dateLabel:analyticsDateLabel(point.date),note:'',value:format(point.value),detail:point.personalRecord?'Ja':'–'}))
  };
}

document.addEventListener('alpine:init',()=>{
  const svgNamespace='http://www.w3.org/2000/svg';
  function svgElement(tag,attributes={},text=''){
    const element=document.createElementNS(svgNamespace,tag);
    for(const [name,value] of Object.entries(attributes))element.setAttribute(name,String(value));
    if(text)element.textContent=text;
    return element;
  }
  Alpine.directive('training-chart',(element,{expression},{effect,evaluateLater,cleanup})=>{
    const evaluateGraph=evaluateLater(expression);
    effect(()=>evaluateGraph(graph=>{
      if(!graph){element.replaceChildren();return;}
      const svg=svgElement('svg',{class:'analytics-chart',viewBox:graph.viewBox,role:'img','aria-label':graph.label});
      for(const line of graph.gridlines){
        svg.append(svgElement('line',{x1:line.x1,x2:line.x2,y1:line.y,y2:line.y,class:'chart-gridline'}));
        svg.append(svgElement('text',{x:line.textX,y:line.textY,'text-anchor':'end'},line.label));
      }
      svg.append(svgElement('polyline',{class:'chart-series',points:graph.polyline,'stroke-dasharray':graph.documented?'7 6':'none'}));
      for(const point of graph.points){
        const circle=svgElement('circle',{class:point.className,cx:point.cx,cy:point.cy,r:point.radius});
        circle.append(svgElement('title',{},point.title));
        svg.append(circle);
      }
      for(const date of graph.dates)svg.append(svgElement('text',{x:date.x,y:date.y,'text-anchor':date.anchor},date.label));
      element.replaceChildren(svg);
    }));
    cleanup(()=>element.replaceChildren());
  });
});
