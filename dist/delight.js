/* Optional, decorative discoveries. No quantitative data is modified. */
const root = document.documentElement;
let noteBox, noteTitle, noteCopy, noteTimer, flashFrame, flashTimer;
function reveal(title, copy) {
  if (!noteBox) {
    noteBox = document.createElement('div');
    noteBox.className = 'discovery-note';
    noteBox.setAttribute('role', 'status');
    noteTitle = document.createElement('strong');
    noteCopy = document.createElement('span');
    noteBox.append(noteTitle, noteCopy);
    document.body.append(noteBox);
  }
  noteTitle.textContent = title;
  noteCopy.textContent = copy;
  noteBox.classList.add('shown');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => noteBox.classList.remove('shown'), 5200);
  root.classList.remove('research-flash');
  cancelAnimationFrame(flashFrame);
  flashFrame = requestAnimationFrame(() => root.classList.add('research-flash'));
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => root.classList.remove('research-flash'), 750);
}

const notes = [
  ['Observation', 'A model begins with a question, not an answer.'],
  ['Signal acquired', 'A pattern is a hypothesis until it survives scrutiny.'],
  ['Execution resolved', 'Evidence, risk and execution. Three parts of one decision.'],
  ['From Kharagpur', 'Ansuk studies how to estimate wireless channels while they are changing.'],
  ['A different signal', 'At Nokia, Ansuk worked on how learning agents adapt to unfamiliar radio conditions.'],
  ['Same question', 'Radio channels and markets both led Ansuk to ask how a decision holds up when conditions change.'],
  ['First prototype', 'The 1 in Trident 1 marks the first automated agent in this research project.'],
  ['Two markets', 'Trident 1 studies options on NIFTY and BANK NIFTY.'],
  ['Thin evidence', 'One good session rarely tells you how a strategy behaves across market conditions.'],
  ['Time in the book', 'An order can see a different book by the time it arrives.'],
  ['Fifty milliseconds', 'The replay allows 50 ms between an order decision and its simulated arrival.'],
  ['The partial fill', 'Liquidity can decide how much of an order actually gets filled.'],
  ['The bill arrives', 'Brokerage, taxes and exchange charges all make it into the net result.'],
  ['Quiet session', 'A day with zero trades still belongs in the research record.'],
  ['Trace the trade', 'The ledger lets you follow a position from its entry fill to its exit.'],
  ['A closer look', 'The curve gives you the shape. The individual sessions let you inspect it.'],
  ['Left and right', 'Focus the NAV chart and use the arrow keys to look through individual closes.'],
  ['Below the peak', 'Drawdown measures distance from an earlier equity high.'],
  ['Replay room', 'The results let you study a decision against recorded ticks and simulated fills.'],
  ['Unfamiliar conditions', 'What worked in one regime is a question worth revisiting in the next.'],
  ['Independent by design', 'Trident is Ansuk’s independent project for studying automated decisions under uncertainty.'],
  ['Before the number', 'Ask which assumptions a result depends on before deciding how much weight to give it.']
];
let remainingNotes = [];
let lastNote;

function nextEngineNote() {
  if (!remainingNotes.length) {
    remainingNotes = notes.slice();
    for (let i = remainingNotes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remainingNotes[i], remainingNotes[j]] = [remainingNotes[j], remainingNotes[i]];
    }
    remainingNotes.length = 12 + Math.floor(Math.random() * 6);
    const top = remainingNotes.length - 1;
    if (remainingNotes[top] === lastNote) {
      const other = Math.floor(Math.random() * top);
      [remainingNotes[top], remainingNotes[other]] = [remainingNotes[other], remainingNotes[top]];
    }
  }
  lastNote = remainingNotes.pop();
  return lastNote;
}
const engine = document.querySelector('.engine-label');
const hero = engine?.closest('.hero');
engine?.addEventListener('click', event => {
  const detail = event.detail ? { clientX: event.clientX, clientY: event.clientY } : {};
  hero.dispatchEvent(new CustomEvent('trident:signal', { detail }));
});
hero?.addEventListener('trident:signal', event => {
  if (!event.detail) return;
  const [title, copy] = nextEngineNote();
  reveal(title, copy);
});
let footCount=0;document.querySelector('.footer-discovery')?.addEventListener('click',()=>{if(++footCount%3===0)reveal('Three points, one rule.','Observe. Question. Verify.');});
const chart=document.querySelector('#performance-chart');let chartHint=false;function hint(){if(chartHint)return;chartHint=true;reveal('Explore the evidence','Use the left and right arrow keys when the chart is focused to inspect daily closing values.');}chart?.addEventListener('focus',hint);chart?.addEventListener('pointerenter',hint);
let keys='';document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target.closest?.('input,textarea,select,[contenteditable]')||e.key.length!==1)return;keys=(keys+e.key.toLowerCase()).slice(-7);if(keys==='trident'){keys='';reveal('Research mode','Curiosity is the first instrument. The second is skepticism.');document.querySelector('.hero')?.dispatchEvent(new Event('trident:signal'));}});
