import {createBoard, runCommand, COMMANDS} from './model.mjs';
const HINTS = [
  'Configuration needs more than a valid image. What board conditions must be satisfied before configuration can start?',
  'Use the Schematic to locate the FPGA supplies. Compare a test point with its nominal voltage.',
  'TP2 is the core supply. The sequencer enable comes from MCU pin PB7. Measure the rail and read the pin before changing anything.',
  'A low PB7 disables the sequencer. Try gpio write PB7 high, then measure the rail and read PB8 (PGOOD). Runtime GPIO writes are temporary.',
  'Check startup show. Save the corrected PB7 boot policy, then configure the FPGA, run test link and test regression. A durable fix survives reboot.'
];
const docs = {
 brief: `<h3>Case 01 · First power-on</h3><p>You have a BL-01 prototype, a USB debug probe, and two prebuilt images. Bring up the MCU, configure the FPGA, and prove the SPI link works after a reboot.</p><ol><li>List the images with <code>files</code>.</li><li>Flash the MCU monitor, then attempt FPGA configuration.</li><li>Investigate any failure before changing board state.</li><li>Verify the fix, including reboot behavior.</li></ol><p>Use the console on the right. Commands contains syntax; Schematic contains engineering information. Selecting a command prepares it for you to edit—it does not execute it.</p><h4>Model boundaries</h4><p>Fictional board. No real devices, file uploads, shell access, or network commands. Readings are deterministic, settled nominal values. The sequencer models a 20 ms startup as one completed operation; analog transients, component tolerances and thermal behavior are not simulated.</p>`,
 schematic: `<h3>BL-01 · Schematic excerpt</h3><p>USB 5 V → U2 MCU regulator → MCU_3V3. The debug probe and MCU remain powered independently of the FPGA domain.</p><p>MCU PB7 → U3 SEQ_EN (active high, external pulldown). U3 sequences FPGA_CORE → FPGA_AUX → FPGA_IO. PB8 ← U3 PGOOD (read-only). The supervisor holds FPGA configuration reset until all three rails are valid; I/O isolation prevents back-powering from the MCU.</p><table><thead><tr><th>Point</th><th>Net</th><th>Nominal</th></tr></thead><tbody><tr><td>TP1</td><td>MCU_3V3</td><td>3.300 V</td></tr><tr><td>TP2</td><td>FPGA_CORE</td><td>1.200 V</td></tr><tr><td>TP3</td><td>FPGA_AUX</td><td>1.800 V</td></tr><tr><td>TP4</td><td>FPGA_IO</td><td>3.300 V</td></tr><tr><td>TP5</td><td>SEQ_EN</td><td>0 / 3.300 V</td></tr><tr><td>TP6</td><td>GND</td><td>0.000 V</td></tr></tbody></table><p>These are BL-01 model values, not specifications for a commercial FPGA. FPGA configuration is volatile and is lost when its supplies drop. The MCU monitor programs the FPGA via an isolated configuration interface. Its boot policy is stored separately from controller.bin.</p><p>PA5 controls a user LED only. The 1 MHz SPI echo design requires completed configuration. Regression reboots the MCU, waits for power-good, reloads logic.bit and checks 256 echo frames.</p>`,
 board: `<h3>BL-01 · Board overview</h3><div class="lab-board-frame"><img src="assets/lab/board.svg" alt="Fictional BL-01 board with MCU, FPGA, memory, sequencer, voltage regulators, clock oscillators, JTAG and six test points." width="640" height="350" /></div><div class="lab-board-actions"><button type="button" data-zoom aria-pressed="false">Zoom board</button>${[1,2,3,4,5,6].map(n=>`<button type="button" data-point="TP${n}">TP${n}</button>`).join('')}</div><p class="lab-caption lab-board-note">Select a test point to prepare a measurement. Run it in the console. Schematic maps nets and nominal voltages.</p>`
};
export async function mountLab(shell) {
  await new Promise((resolve,reject) => {
    const css=document.createElement('link'); css.rel='stylesheet'; css.href=new URL('./lab.css',import.meta.url).href;
    css.onload=resolve; css.onerror=()=>{css.remove();reject(new Error('Styles unavailable'));}; document.head.append(css);
  });
  let state=createBoard(), history=[], cursor=0, selected='board', transitioning=false;
  const teaser=shell.querySelector('.lab-teaser');
  const workspace=document.createElement('div'); workspace.className='lab-workspace'; workspace.hidden=true;
  workspace.innerHTML=`<div class="lab-top"><div><h2>Bring-up Lab</h2><p>MCU + FPGA · simulated board</p></div><button type="button" data-exit>Exit lab ×</button></div>
  <div class="lab-progress" aria-label="Validation progress"><span data-stage="mcu"></span><span data-stage="fpga"></span><span data-stage="link"></span></div>
  <div class="lab-main"><div class="lab-inspector"><div class="lab-toolbar" role="group" aria-label="Inspection views">${['brief','board','schematic','commands','evidence'].map(v=>`<button type="button" data-view="${v}" aria-pressed="${v==='board'}">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}</div><div class="lab-doc" tabindex="0" role="region" aria-label="Board inspection"></div></div>
  <div class="lab-console"><div class="lab-console-head">Board console <span>Local simulation</span><button type="button" data-hint>Hint</button></div><div class="lab-log" role="log" aria-label="Command results" aria-live="polite" aria-relevant="additions" tabindex="0"></div><form class="lab-form"><label for="lab-command">board&gt;</label><input id="lab-command" aria-label="Board command" placeholder="Type help to begin" maxlength="160" autocomplete="off" autocapitalize="off" spellcheck="false" list="lab-command-list" enterkeyhint="send" /><datalist id="lab-command-list">${COMMANDS.map(c=>`<option value="${c}"></option>`).join('')}</datalist><button type="submit">Run</button></form></div></div>
  <div class="lab-footer"><span data-summary>Configure both devices. Verify the link.</span><button type="button" data-reset>Restart case</button></div>`;
  shell.append(workspace);
  const doc=workspace.querySelector('.lab-doc'), log=workspace.querySelector('.lab-log'), input=workspace.querySelector('input'), reset=workspace.querySelector('[data-reset]');
  function append(text,kind='info') { const p=document.createElement('p');p.className=kind;p.textContent=text;log.append(p);while(log.childElementCount>100) log.firstElementChild.remove();log.scrollTop=log.scrollHeight; }
  function view(name) {
    selected=name;
    workspace.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===name)));
    if(name==='commands') doc.innerHTML=`<h3>Command reference</h3><p>Select to insert, edit if needed, then Run. Values are case-insensitive. Up/Down recalls history. This is a limited board CLI, not a system shell.</p>${COMMANDS.map(c=>`<button type="button" class="lab-command" data-command="${c}">${c}</button>`).join('')}<p>measure uses the simulated external meter, so it works before MCU flashing. GPIO and boot-policy commands require the MCU monitor. startup set writes nonvolatile configuration; gpio write changes only the running state.</p>`;
    else if(name==='evidence') {
      doc.innerHTML='<h3>Investigation record</h3><p>Measurements and validation results collected in this session.</p>';
      if(!state.evidence.length) doc.insertAdjacentHTML('beforeend','<p>No evidence yet. Start with the supplied images.</p>');
      const ul=document.createElement('ul');for(const e of state.evidence){const li=document.createElement('li');li.textContent=e;ul.append(li);}doc.append(ul);
    } else doc.innerHTML=docs[name];
    doc.scrollTop=0;
  }
  function update() {
    const stages=[['mcu',state.mcu,'MCU flashed','MCU pending'],['fpga',state.configured,'FPGA configured',state.failure?'FPGA not ready':'FPGA pending'],['link',state.verified,'Regression passed',state.link?'Link passed · regression pending':'Link pending']];
    for(const [key,done,yes,no] of stages){const el=workspace.querySelector(`[data-stage="${key}"]`);el.textContent=`${done?'✓':key==='fpga'&&state.failure?'!':'○'} ${done?yes:no}`;el.className=done?'done':key==='fpga'&&state.failure?'failed':'';}
    workspace.querySelector('[data-summary]').textContent=state.verified?`Validation complete · ${state.tests} tests · ${state.hints} hints`:`${state.tests} tests · ${state.evidence.length} observations · ${state.hints} hints`;
    shell.classList.toggle('lab-case-done',state.verified);
    if(selected==='evidence')view('evidence');
  }
  function prepare(command) { input.value=command;input.focus({preventScroll:true}); if(matchMedia('(max-width:700px), (max-width:1000px) and (pointer:coarse)').matches) input.scrollIntoView({block:'nearest',behavior:'auto'}); }
  // Recheck after the visual viewport shrinks for an on-screen keyboard.
  function keepCommandVisible() {
    if(document.activeElement!==input || workspace.hidden || !matchMedia('(max-width:700px), (max-width:1000px) and (pointer:coarse)').matches) return;
    const rect=workspace.querySelector('.lab-form').getBoundingClientRect();
    const viewport=window.visualViewport;
    const top=(viewport?.offsetTop || 0)+72;
    const bottom=(viewport?.offsetTop || 0)+(viewport?.height || innerHeight)-16;
    if(rect.bottom>bottom) window.scrollBy({top:rect.bottom-bottom,behavior:'instant'});
    else if(rect.top<top) window.scrollBy({top:rect.top-top,behavior:'instant'});
  }
  input.addEventListener('focus',()=>requestAnimationFrame(keepCommandVisible));
  window.visualViewport?.addEventListener('resize',keepCommandVisible);
  window.addEventListener('resize',keepCommandVisible);
  workspace.querySelector('.lab-form').addEventListener('submit',e=>{
    e.preventDefault(); const value=input.value.trim();if(!value)return;
    history.push(value);if(history.length>100)history.shift();cursor=history.length;
    const response=runCommand(state,value);input.value='';
    if(response.kind==='clear')log.replaceChildren();else {append(`board> ${value}`,'command');append(response.text,response.kind);}
    reset.textContent='Restart case';update();
  });
  input.addEventListener('keydown',e=>{
    if(e.key==='ArrowUp'||e.key==='ArrowDown') { e.preventDefault();cursor=Math.max(0,Math.min(history.length,cursor+(e.key==='ArrowUp'?-1:1)));input.value=history[cursor]||''; }
  });
  workspace.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.view)view(b.dataset.view);
    if(b.dataset.command)prepare(b.dataset.command);
    if(b.dataset.point)prepare(`measure ${b.dataset.point}`);
    if(b.hasAttribute('data-zoom')) { const on=doc.querySelector('.lab-board-frame').classList.toggle('zoom');b.setAttribute('aria-pressed',String(on));b.textContent=on?'Fit board':'Zoom board'; }
    if(b.hasAttribute('data-hint')) {const i=Math.min(state.hints,HINTS.length-1);state.hints=Math.min(state.hints+1,HINTS.length);append(`Hint ${i+1}/${HINTS.length}\n${HINTS[i]}`,'hint');update();}
    if(b.hasAttribute('data-reset')) {
      if(reset.textContent!=='Confirm restart'){reset.textContent='Confirm restart';return;}
      state=createBoard();history=[];cursor=0;log.replaceChildren();welcome();view('brief');reset.textContent='Restart case';update();
    }
    if(b.hasAttribute('data-exit'))close();
  });
  function welcome(){append('BL-01 debug probe connected.\nObjective: configure MCU + FPGA and verify the link after reboot.\nStart with files, or open Commands. All results are simulated.');}
  async function swap(opening) {
    if(transitioning)return;transitioning=true;
    const mobile=matchMedia('(max-width:700px), (max-width:1000px) and (pointer:coarse)').matches;
    const before=shell.getBoundingClientRect().height;
    teaser.hidden=opening;workspace.hidden=!opening;shell.classList.toggle('lab-active',opening);
    const after=shell.getBoundingClientRect().height;
    const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(mobile&&!reduce&&shell.animate) {
      const animation=shell.animate([{height:before+'px'},{height:after+'px'}],{duration:280,easing:'cubic-bezier(.22,.61,.36,1)'});
      await animation.finished.catch(()=>{});
    }
    (opening?workspace:teaser).classList.remove('lab-view-enter');
    if(!reduce) (opening?workspace:teaser).classList.add('lab-view-enter');
    transitioning=false;
    if(opening) {if(!mobile) input.focus({preventScroll:true});else workspace.querySelector('[data-exit]').focus({preventScroll:true});}
    else shell.querySelector('#lab-enter').focus({preventScroll:true});
  }
  function close(){swap(false);}
  workspace.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}});
  welcome();view('board');update();
  return {open(){swap(true);}};
}
