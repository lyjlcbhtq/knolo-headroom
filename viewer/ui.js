// All examples and logic come from local files at build time.
const el = id => document.getElementById(id);
const gi = 1073741824n;
const pressed = (button, enabled) => button.setAttribute('aria-pressed', String(enabled));
const clone = x => JSON.parse(JSON.stringify(x));
const fmt = n => BigInt(n).toLocaleString('en-US');
function amount(n) {
  n = BigInt(n);
  if (!n) return '0 B';
  if (n % gi === 0n) return n / gi + ' GiB';
  if (n % 1048576n === 0n) return n / 1048576n + ' MiB';
  if (n < 1048576n && n > -1048576n) return fmt(n)+' B';
  return '≈' + (Number(n) / Number(gi)).toLocaleString('en-US',{maximumFractionDigits:3}) + ' GiB';
}
let caseName, plan, original, report, mode, volume, active;
function loadCase(name, data = examples[name]) {
  caseName = name;
  plan = clone(data);
  original = clone(plan);
  volume = 0;
  mode = 'worst';
  document.querySelectorAll('[data-case]').forEach(b => pressed(b,b.dataset.case === name));
  const ctl = el('controls');
  const slider = (label,low,high,initial) =>
    '<div class="split"><label for="range">'+label+'</label><output id="number" for="range"></output></div>' +
    '<input id="range" type="range" min="'+low+'" max="'+high+'" value="'+initial+'">' +
    '<div class="split minmax"><span>'+low+' GiB</span><span>'+high+' GiB</span></div>';
  const toggle = (text) => '<label class="toggle"><input type="checkbox" id="toggle">'+text+'</label>';
  if (name === 'install') {
    ctl.innerHTML = slider('Stage free',10,20,14) + toggle('Index after publish') +
      '<p>Keep 2 GiB free on each drive. The expanded model and archive overlap while unpacking.</p>';
  } else if (name === 'crossed') {
    ctl.innerHTML = slider('Left free',7,15,8) + '<p>Two transfers use each other’s destination as scratch. Each drive keeps a 2 GiB reserve.</p>';
  } else if (name === 'missing') {
    ctl.innerHTML = toggle('Supply the 7 GiB estimate') + '<p>Leave the estimate unknown to see why a planner may need to stop.</p>';
  } else if (name === 'exact') {
    ctl.innerHTML = toggle('Add one byte') + '<p>Watch the equality boundary. Rounded GiB labels can conceal the extra byte.</p>';
  } else {
    ctl.innerHTML = '<p>Inspect or edit your custom ledger using the JSON editor. No data leaves the tab.</p>';
  }
  const refresh = () => {
    if (el('range')) {
      el('number').textContent = el('range').value+' GiB';
      plan.volumes[0].free = String(BigInt(el('range').value) * gi);
    }
    if (name === 'install') plan.steps[3].after = [el('toggle').checked?'Publish':'Fetch'];
    if (name === 'missing') plan.steps[1].write[0].bytes = el('toggle').checked?String(7n*gi):null;
    if (name === 'exact') plan.steps[1].write[0].bytes = String(7n*gi + (el('toggle').checked?1n:0n));
    recalculate();
  };
  if (el('range')) el('range').addEventListener('input',refresh);
  if (el('toggle')) el('toggle').addEventListener('change',refresh);
  refresh();
}

function recalculate() {
  report = analyze(plan);
  const {verdict, schedules, fitting} = report;
  const modified = caseName === 'custom' || JSON.stringify(plan) !== JSON.stringify(original);
  el('sourceInfo').classList.toggle('changed',modified);
  el('sourceInfo').textContent = modified ? 'Local what-if. These changes are outside the pinned examples.'
    : 'Original case from the pinned Knolo pack. All example sizes are synthetic.';
  const unknown = verdict === 'unknown';
  el('plotArea').hidden = el('ledger').hidden = unknown;
  el('withhold').hidden = !unknown;
  el('seg').hidden = unknown || schedules < 2;
  el('counter').textContent = unknown ? 'Missing evidence' : schedules === 1
    ? fitting ? 'The only legal order fits' : 'The only legal order fails'
    : fmt(fitting)+' of '+fmt(schedules)+' orders fit';
  el('conclusion').textContent = {
    all:'Within budget.', some:'Order matters.', none:'No order fits.', unknown:'Need more data.'
  }[verdict];
  el('advice').textContent = {
    all:'Any legal order fits.', some:'Use a fixed order.', none:'Stop before writing.', unknown:'Hold this plan.'
  }[verdict];
  el('path').replaceChildren();
  if (unknown) {
    el('story').textContent = 'An unknown size can change the peak. No schedule can be recommended yet.';
    el('withhold').textContent = 'Missing byte estimates';
    for (const key of report.missing) {
      const line = document.createElement('strong');
      line.textContent = key;
      el('withhold').append(line);
    }
    el('context').textContent = 'Supply the missing measurements before rechecking. Never count an unknown allocation as zero.';
    el('volumes').replaceChildren();
    el('graph').replaceChildren();
    return;
  }
  const chosen = report.best;
  if (verdict !== 'none') {
    chosen.order.forEach((id,i) => {
      const pill = document.createElement('span');
      pill.textContent = id;
      if (i) { const arrow = document.createElement('i'); arrow.textContent='→';el('path').append(arrow); }
      el('path').append(pill);
    });
  } else {
    el('path').textContent = 'Best attainable minimum margin: '+fmt(chosen.margin)+' bytes';
  }
  el('context').textContent = verdict === 'none'
    ? 'Even the best serial order crosses a limit. Review the volumes and allocation sizes before trying again.'
    : 'This order leaves at least '+amount(chosen.margin)+' beyond the reserves. Running steps in parallel can change the peak.';
  if (caseName === 'crossed' && !modified) {
    el('context').textContent = 'Each drive can peak at 6 GiB on its own. The two minima belong to different orders. Neither order fits both drives.';
  }
  showBreach();
  draw();
}

function showBreach() {
  const breach = report[mode]?.firstBreach;
  if (breach) volume = report.volumes.findIndex(v => v.id === breach.volume);
}

function draw() {
  const r = report[mode];
  if (!r) return;
  const v = report.volumes[volume];
  const budget = BigInt(v.budget);
  const peak = BigInt(r.peak[volume]);
  const breach = r.firstBreach;
  const name = v.id;
  const where = breach ? (breach.at || 'the initial snapshot') : '';
  pressed(el('worst'),mode === 'worst');
  pressed(el('best'),mode === 'best');
  el('story').textContent = breach ? where + ' exceeds the ' + breach.volume + ' budget by ' + amount(breach.shortBy) + '. ' +
    (report.fitting ? 'Compare the best order to avoid the spike.' : 'Each volume must fit in the same order.')
    : 'Every step in this order respects the reserves. '+
      (report.verdict === 'some'?'A different order can still run out of space.':'All writes are counted before each release.');
  if (caseName === 'install' && !breach) {
    el('story').textContent = 'Waiting to index keeps the staging peak at '+ amount(r.peak[0])+'. The same 7 GiB model lands in the library.';
    if (r.order.indexOf('Index') < r.order.indexOf('Expand'))
      el('story').textContent = 'The staging drive can now hold even the early index. The same 7 GiB model lands in the library.';
  }
  el('counter').classList.toggle('over',!!breach);
  el('conclusion').closest('.paper').classList.toggle('bad',!!breach);
  el('volumes').replaceChildren();
  report.volumes.forEach((vol,i) => {
    const button = document.createElement('button');
    button.textContent = vol.id;
    button.title = 'Inspect '+vol.id;
    pressed(button,i === volume);
    button.onclick = () => {volume = i;draw();el('volumes').children[i].focus({preventScroll:true});};
    el('volumes').append(button);
  });
  const values = r.trace.map(x => BigInt(x.beforeRelease[volume]));
  active = Math.max(0,values.findIndex(value => value === peak));
  const wrap = el('graph');
  const mobile = wrap.clientWidth < 570;
  const n = values.length;
  const width = Math.max(mobile ? 340 : 710, n * (mobile ? 57 : 91) + 35);
  const height = mobile ? 218 : 250;
  const floor = height - 42;
  const span = floor - 44;
  const left = mobile ? 10:22;
  const slot = (width - left*2) / n;
  const unit = Math.max(1,Math.min(slot*.55,mobile?48:85));
  const thick = Math.min(unit*.19,14);
  const scale = Number(max(max(0n,budget),peak) || 1n);
  const y = x => floor - Number(x)/scale*span;
  const guide = y(max(budget,0n));
  const maxLabel = amount(budget) + ' budget';
  let svg = '<svg role="group" aria-label="Byte allocations by event" viewBox="0 0 '+width+' '+height+'" style="min-width:'+(n>5?width:0)+'px">' +
    '<defs><pattern id="warnLines" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="6" height="6" fill="#e9672d"/><rect width="2" height="6" fill="#ffab71"/></pattern></defs>';
  for (let i=0;i<=4;i++) {
    const level = floor-i*span/4;
    svg += '<path d="M5 '+level+'H'+(width-5)+'" fill="none" stroke="#d4ded6" stroke-dasharray="'+(i?'2 4':'0')+'"/>';
  }
  svg+='<path d="M4 '+guide+'H'+(width-8)+'" stroke="#354b46" fill="none" stroke-width="1.25" stroke-dasharray="5 4" pointer-events="none"/>';
  values.forEach((value,i) => {
    const x = left+(i+.5)*slot;
    const top = y(value), depth = thick;
    const a = x-unit/2,b = x+unit/2;
    const over = value > budget;
    const color = over?'#d55120':'#297960';
    const id = r.trace[i].step;
    const labelSize = mobile ? 12:14;
    const label = id.length > (mobile?8:12) ? id.slice(0,mobile?6:10)+'…' : id;
    const valueLabel = value % gi === 0n ? String(value/gi) : '≈'+Number((Number(value)/Number(gi)).toPrecision(3));
    const displayValue = valueLabel.length>8 ? (Number(value)/Number(gi)).toExponential(1) : valueLabel;
    svg += '<g tabindex="0" role="button" class="bar" data-index="'+i+'" aria-label="'+id+', '+fmt(value)+' bytes" aria-pressed="'+(active===i)+'">' +
     '<title>'+id+' · '+fmt(value)+' bytes before release</title>'+
     '<rect class="hit" x="'+(x-slot*.48)+'" y="18" width="'+(slot*.96)+'" height="'+(height-23)+'" rx="6"/>' +
     '<g pointer-events="none">';
    if (value > 0n) {
      svg += '<path d="M'+a+' '+top+'L'+x+' '+(top+depth)+'V'+(floor+depth)+'L'+a+' '+floor+'Z" fill="#439579"/>'+
        '<path d="M'+x+' '+(top+depth)+'L'+b+' '+top+'V'+floor+'L'+x+' '+(floor+depth)+'Z" fill="#1d6855"/>';
      if(over){
        const bottom = Math.min(floor,Math.max(guide,top+2));
        svg += '<path d="M'+a+' '+top+'L'+x+' '+(top+depth)+'V'+(bottom+depth)+'L'+a+' '+bottom+'Z" fill="url(#warnLines)"/>' +
          '<path d="M'+x+' '+(top+depth)+'L'+b+' '+top+'V'+bottom+'L'+x+' '+(bottom+depth)+'Z" fill="#c44c1d"/>';
      }
      const size = value % gi === 0n && value <= 20n*gi ? Number(value/gi) : 0;
      for(let tick=1;tick<size;tick++){
        const yy = top+(floor-top)*tick/size;
        svg += '<path d="M'+a+' '+yy+'L'+x+' '+(yy+depth)+'L'+b+' '+yy+'" fill="none" stroke="#fff" opacity=".46" stroke-width=".85"/>';
      }
    }
    svg += '<path d="M'+a+' '+top+'L'+x+' '+(top-depth)+'L'+b+' '+top+'L'+x+' '+(top+depth)+'Z" stroke="'+(value?'none':'#b3c8b9')+'" fill="'+(value===0n?'#e7eee6':over?'#ff9b5f':'#83c3a4')+'"/>'+
      '<text x="'+x+'" y="'+(top-depth-6)+'" text-anchor="middle" style="paint-order:stroke;stroke:#fffefa;stroke-width:4px;fill:'+color+';font-weight:700;font-size:'+labelSize+'px">'+displayValue+'</text></g>'+
      '<text class="label" text-anchor="middle" style="font-size:'+labelSize+'px" x="'+x+'" y="'+(height-12)+'">'+label+'</text>' +
      '<rect id="sel'+i+'" x="'+(x-11)+'" y="'+(height-5)+'" width="22" height="3" fill="#133c33" rx="1" opacity="'+(active===i?1:0)+'"/></g>';
  });
  svg+='<text x="4" y="12" font-size="'+(mobile?10:12)+'">GiB · before release</text><text text-anchor="end" x="'+(width-6)+'" y="12" style="font-weight:700;fill:#122f2d;font-size:'+(mobile?10:12)+'px">'+maxLabel+'</text></svg>';
  wrap.innerHTML=svg;
  function inspect(i) {
    active = i;
    const t = r.trace[i], before=BigInt(t.beforeRelease[volume]), after=BigInt(t.afterRelease[volume]);
    const delta = budget-before;
    const focus=el('focus');
    const stepName = plan.steps.find(s=>s.id===t.step);
    focus.classList.toggle('warn',delta<0);
    focus.innerHTML='<span class="count">'+String(i+1).padStart(2,'0')+'</span><div><strong>'+t.step+' · '+name+'</strong>'+
      amount(before)+' in use, '+amount(before-after)+' released, '+amount(after)+' left in use.'+
      '</div><div class="reading">'+(delta<0?'−':'+')+amount(delta<0?-delta:delta)+'</div>';
    focus.title='Margin to budget: '+fmt(delta)+' bytes. Writes in step: '+(stepName.write.map(w=>w.id).join(', ')||'none');
    wrap.querySelectorAll('.bar').forEach((bar,j) => {
      pressed(bar,j===i);
      el('sel'+j).setAttribute('opacity',j===i?'1':'0');
    });
  }
  wrap.querySelectorAll('.bar').forEach((bar,i) => {
    bar.onclick=()=>inspect(i);
    bar.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){ e.preventDefault();inspect(i); }
    };
  });
  inspect(active);
  el('ledgerTable').innerHTML='<table><thead><tr><th>Step</th><th>Volume</th><th>Budget</th><th>Before release</th><th>After release</th><th>Margin</th></tr></thead><tbody>'+
    r.trace.map(t=>report.volumes.map((v,i)=>'<tr><td>'+t.step+'</td><td>'+v.id+'</td><td>'+fmt(v.budget)+'</td><td>'+fmt(t.beforeRelease[i])+'</td><td>'+fmt(t.afterRelease[i])+'</td><td>'+fmt(BigInt(v.budget)-BigInt(t.beforeRelease[i]))+'</td></tr>').join('')).join('')+'</tbody></table>';
}

for(const button of document.querySelectorAll('[data-case]')) button.onclick=()=>loadCase(button.dataset.case);
for(const k of ['best','worst']) el(k).onclick=()=>{mode=k;showBreach();draw();};
el('reset').onclick=()=>loadCase(caseName,original);
el('proofOpen').onclick=()=>el('sourceDialog').showModal();
el('customOpen').onclick=()=>{el('input').value=JSON.stringify(plan,null,2);el('error').textContent='';el('customDialog').showModal();};
el('sample').onclick=()=>{el('input').value=JSON.stringify(examples.install,null,2);el('error').textContent='';};
el('apply').onclick=()=>{
  try {
    const value=JSON.parse(el('input').value);
    analyze(value);
    el('customDialog').close();
    loadCase('custom',value);
  }catch(e){el('error').textContent='Check the plan. '+e.message;}
};
for (const [name,value] of Object.entries(proof)) {
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=name;dd.textContent=value;el('hashes').append(dt,dd);
}
let cachedWidth = 0;
new ResizeObserver(entries=>{
  const width=entries[0].contentRect.width;
  if (width && width!==cachedWidth && report && report.verdict!=='unknown') {
    cachedWidth = width;
    draw();
  }
}).observe(el('graph'));
loadCase('install');
