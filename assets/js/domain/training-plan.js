'use strict';
// Alle Trainingsinhalte sind hier zentral definiert. Änderungen am Plan benötigen keine UI-Anpassung.
const TRAINING_PLAN = {
  phases: [
    { id: 'MK', name: 'Maximalkraft', description: 'Schwer und kontrolliert. Meist 1–2 Wiederholungen in Reserve.', rest: '3–4 min' },
    { id: 'KA', name: 'Kraftausdauer', description: 'Gleichmäßig arbeiten, Wiederholungen über mehrere Sätze sammeln.', rest: '1–2 min' },
    { id: 'EK', name: 'Explosivkraft', description: 'Jede Wiederholung schnell und sauber. Bei deutlichem Geschwindigkeitsverlust stoppen.', rest: '2–3 min' }
  ],
  splits: [
    { id:'push', name:'Push', goal:6, muscles:'Brust · Schulter · Trizeps', note:'Erhöhte Liegestütze und Dips sind Alternativen, nicht zusätzliche Pflichtübungen. Für schwere Liegestütze das Startgewicht vorsichtig ermitteln.', exercises:[
      { id:'pushup', bodyweight:true, name:'Liegestütze', variants:{MK:[4,'3–5','3–4 min','Mit Zusatzgewicht'],KA:[4,'10–12','2 min','Körpergewicht'],EK:[4,'3','3 min','Explosiv']} },
      { id:'decline', bodyweight:true, name:'Liegestütze mit erhöhten Beinen / Dips', all:[2,'5–6','2 min','Eine Variante wählen; Dips 5–7 Wdh.'] },
      { id:'pike', bodyweight:true, name:'Pike Push-ups', all:[2,'6–10','2 min','Kontrolliert'] },
      { id:'lateral', name:'Seitheben', all:[3,'12–20','90 s','Muskelaufbau'] },
      { id:'triceps', name:'Trizepsstrecken über Kopf', all:[2,'10–15','90 s','Langer Trizepskopf; schmerzfrei'] }
    ]},
    { id:'pull', name:'Pull', goal:6, muscles:'Rücken · Bizeps · Hintere Schulter · Nacken · Core', note:'Schwere Klimmzüge zunächst mit 2,5–5 kg testen. Für Kraftausdauer bei Bedarf ein Band verwenden. Nackentraining ist hier als Trapeztraining (Shrugs) gemeint.', exercises:[
      { id:'pullup', bodyweight:true, name:'Klimmzüge im Obergriff', variants:{MK:[4,'3–5','3–4 min','Mit Zusatzgewicht'],KA:[4,'4–5','2 min','Optional mit Band und mehr Wdh.'],EK:[4,'3','3 min','Explosiv']} },
      { id:'chinup', bodyweight:true, name:'Klimmzüge im Untergriff', all:[2,'5–6','2 min','Kontrolliert'] },
      { id:'row', bodyweight:true, name:'Rudern an Ringen', variants:{MK:[3,'8–10','2 min','Kontrolliert'],KA:[3,'10–12','2 min','Kontrolliert'],EK:[3,'8–10','2 min','Kontrolliert']} },
      { id:'rear', name:'Hintere Schulter isoliert', all:[2,'12–20','90 s','Muskelaufbau'] },
      { id:'shrug', name:'Nacken / Trapez (Shrugs)', all:[2,'12–15','90 s','Kontrolliert'] },
      { id:'core', bodyweight:true, name:'Hängendes Beinheben', all:[3,'8–12','90 s','Ohne Schwung'] }
    ]},
    { id:'legs', name:'Legs', goal:4, muscles:'Oberschenkel · Gesäß · Waden · Unterer Rücken', note:'Zunächst sichere gewichtete Kniebeugen mit 6–8 Wdh. statt schwerer 3–5er-Sätze. Schlittenleistung hängt von Untergrund und Gerät ab. Sprünge nur schmerzfrei.', exercises:[
      { id:'squat', bodyweight:true, name:'Kniebeugen', variants:{MK:[3,'6–8','3 min','Mit Zusatzgewicht'],KA:[3,'12–15','2 min','Kontrolliert'],EK:[3,'5','2–3 min','Sprungkniebeugen']} },
      { id:'sled', name:'Schlitten drücken', unit:'m', variants:{MK:[3,'15','3 min','Schwer'],KA:[4,'20','2 min','Gleichmäßig'],EK:[4,'10','2–3 min','Schnell']} },
      { id:'squat-extra', bodyweight:true, name:'Kniebeugen (ergänzend)', only:'EK', all:[2,'8–10','2 min','Kontrolliert'] },
      { id:'legcurl', name:'Beinbeuger', variants:{MK:[3,'10–12','2 min','Muskelaufbau'],KA:[3,'12–15','2 min','Muskelaufbau'],EK:[3,'10–12','2 min','Muskelaufbau']} },
      { id:'calf', bodyweight:true, name:'Wadenheben', variants:{MK:[3,'10–15','90 s','Mit Zusatzgewicht'],KA:[3,'20–25','90 s','Körpergewicht'],EK:[3,'12–15','90 s','Mit Zusatzgewicht']} },
      { id:'back', bodyweight:true, name:'Rückenstrecker', all:[2,'10–15','90 s','Kontrolliert'] }
    ]}
  ],
  baseline: [ ['pushup','Liegestütze',20],['decline','Erhöhte Liegestütze',8],['pullup','Klimmzüge Obergriff',8],['chinup','Klimmzüge Untergriff',9],['row','Rudern an Ringen',13],['dips','Dips','8–10'],['squat','Kniebeugen',20],['calf','Wadenheben',35] ]
};
function getSplit(splitId) { return TRAINING_PLAN.splits.find(split => split.id === splitId); }
function getPhase(phaseId) { return TRAINING_PLAN.phases.find(phase => phase.id === phaseId); }
function getDefaultExercises(splitId, phaseId) {
  return getSplit(splitId).exercises.filter(exercise => !exercise.only || exercise.only === phaseId).map(exercise => {
    const [sets, repetitions, rest, guidance] = exercise.variants?.[phaseId] ?? exercise.all;
    return {...exercise, sets, repetitions, rest, guidance, unit: exercise.unit ?? 'Wdh.'};
  });
}
// A separate persisted override per split and phase leaves the original plan intact.
function getExercises(splitId, phaseId) {
  return (state.planOverrides[`${splitId}:${phaseId}`] ?? getDefaultExercises(splitId,phaseId)).filter(exercise=>!state.exerciseCatalog?.[exercise.id]?.archived).map(exercise=>catalogResolveExercise(exercise,state.exerciseCatalog));
}

// Only initialize new rows. Historical data and drafts can intentionally have an unknown load.
function initialSetWeight(splitId, phaseId, exercise, type) {
  const guidance = (exercise.guidance ?? '').trim();
  if (/^körpergewicht$/i.test(guidance)) return '0';
  const definition = getSplit(splitId)?.exercises.find(item => item.id === exercise.id);
  if (!definition?.bodyweight || exercise.unit !== (definition.unit ?? 'Wdh.')) return '';
  const prescription = definition.variants?.[phaseId] ?? definition.all;
  if (!prescription || guidance !== prescription[3]) return '';
  if (type === 'work' && /zusatzgewicht/i.test(guidance)) return '';
  return '0';
}
